#![no_std]
//! Keygate for Agents — capability-guarded spending policy for AI agents.
//!
//! An owner grants an agent a capability: per-payment cap, daily cap,
//! recipient allowlist, expiry, instant revocation. The agent may only
//! record (and, in the full flow, settle) payments inside that policy;
//! anything outside is refused with a typed error.
//!
//! Built for Stellar Hacks: Full Orbit (Dec 14–29, 2026). New work;
//! Keygate's capability model is the foundation, this contract is the
//! agent-payments increment.

use soroban_sdk::{
    contract, contracterror, contractimpl, contracttype, symbol_short, Address, Env, Vec,
};

const DAY_SECS: u64 = 86_400;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    NotFound = 1,
    NotOwner = 2,
    NotAgent = 3,
    Revoked = 4,
    Expired = 5,
    OverPerPaymentCap = 6,
    OverDailyCap = 7,
    RecipientNotAllowed = 8,
    InvalidAmount = 9,
    InvalidCap = 10,
    EmptyAllowlist = 11,
    ExpiryInPast = 12,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Capability {
    pub owner: Address,
    pub agent: Address,
    /// Max stroops-equivalent units (token smallest unit) per payment.
    pub per_payment_cap: i128,
    /// Max total per UTC day.
    pub daily_cap: i128,
    pub spent_today: i128,
    /// UTC day index (timestamp / 86400) `spent_today` belongs to.
    pub day: u64,
    /// Unix seconds; payments at/after this are refused.
    pub expires_at: u64,
    pub revoked: bool,
    pub allowlist: Vec<Address>,
}

#[contracttype]
#[derive(Clone)]
enum DataKey {
    NextId,
    Cap(u64),
}

#[contract]
pub struct AgentPolicy;

#[contractimpl]
impl AgentPolicy {
    /// Grant a capability. Owner authorizes. Returns capability id.
    pub fn grant(
        env: Env,
        owner: Address,
        agent: Address,
        per_payment_cap: i128,
        daily_cap: i128,
        allowlist: Vec<Address>,
        expires_at: u64,
    ) -> Result<u64, Error> {
        owner.require_auth();
        if per_payment_cap <= 0 || daily_cap < per_payment_cap {
            return Err(Error::InvalidCap);
        }
        if allowlist.is_empty() {
            return Err(Error::EmptyAllowlist);
        }
        let now = env.ledger().timestamp();
        if expires_at <= now {
            return Err(Error::ExpiryInPast);
        }
        let id: u64 = env.storage().instance().get(&DataKey::NextId).unwrap_or(0);
        let cap = Capability {
            owner,
            agent,
            per_payment_cap,
            daily_cap,
            spent_today: 0,
            day: now / DAY_SECS,
            expires_at,
            revoked: false,
            allowlist,
        };
        env.storage().persistent().set(&DataKey::Cap(id), &cap);
        env.storage().instance().set(&DataKey::NextId, &(id + 1));
        env.events()
            .publish((symbol_short!("grant"), id), cap.agent.clone());
        Ok(id)
    }

    /// Revoke instantly. Only the granting owner.
    pub fn revoke(env: Env, owner: Address, id: u64) -> Result<(), Error> {
        owner.require_auth();
        let mut cap = Self::load(&env, id)?;
        if cap.owner != owner {
            return Err(Error::NotOwner);
        }
        cap.revoked = true;
        env.storage().persistent().set(&DataKey::Cap(id), &cap);
        env.events().publish((symbol_short!("revoke"), id), owner);
        Ok(())
    }

    /// View: would this payment be allowed right now? No state change.
    pub fn check(env: Env, id: u64, recipient: Address, amount: i128) -> Result<(), Error> {
        let cap = Self::load(&env, id)?;
        Self::validate(&env, &cap, &recipient, amount)
    }

    /// Agent records a spend against the capability. Refuses (typed
    /// error, no state change) if revoked, expired, over either cap,
    /// or recipient not allowlisted. In the full flow the x402 client
    /// calls this before signing settlement; a refusal means the agent
    /// never signs.
    pub fn record_spend(
        env: Env,
        agent: Address,
        id: u64,
        recipient: Address,
        amount: i128,
    ) -> Result<i128, Error> {
        agent.require_auth();
        let mut cap = Self::load(&env, id)?;
        if cap.agent != agent {
            return Err(Error::NotAgent);
        }
        Self::validate(&env, &cap, &recipient, amount)?;
        let today = env.ledger().timestamp() / DAY_SECS;
        if cap.day != today {
            cap.day = today;
            cap.spent_today = 0;
        }
        cap.spent_today += amount;
        let remaining = cap.daily_cap - cap.spent_today;
        env.storage().persistent().set(&DataKey::Cap(id), &cap);
        env.events()
            .publish((symbol_short!("spend"), id), (recipient, amount));
        Ok(remaining)
    }

    pub fn get_capability(env: Env, id: u64) -> Result<Capability, Error> {
        Self::load(&env, id)
    }

    fn load(env: &Env, id: u64) -> Result<Capability, Error> {
        env.storage()
            .persistent()
            .get(&DataKey::Cap(id))
            .ok_or(Error::NotFound)
    }

    fn validate(
        env: &Env,
        cap: &Capability,
        recipient: &Address,
        amount: i128,
    ) -> Result<(), Error> {
        if amount <= 0 {
            return Err(Error::InvalidAmount);
        }
        if cap.revoked {
            return Err(Error::Revoked);
        }
        let now = env.ledger().timestamp();
        if now >= cap.expires_at {
            return Err(Error::Expired);
        }
        if amount > cap.per_payment_cap {
            return Err(Error::OverPerPaymentCap);
        }
        if !cap.allowlist.contains(recipient) {
            return Err(Error::RecipientNotAllowed);
        }
        let spent = if cap.day == now / DAY_SECS {
            cap.spent_today
        } else {
            0
        };
        if spent + amount > cap.daily_cap {
            return Err(Error::OverDailyCap);
        }
        Ok(())
    }
}

#[cfg(test)]
mod test;
