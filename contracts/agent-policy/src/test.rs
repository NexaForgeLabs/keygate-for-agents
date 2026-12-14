use super::*;
use soroban_sdk::{
    testutils::{Address as _, Ledger as _},
    vec, Address, Env,
};

const NOW: u64 = 1_700_000_000; // fixed ledger time

struct Fixture {
    env: Env,
    client: AgentPolicyClient<'static>,
    owner: Address,
    agent: Address,
    merchant: Address,
    stranger: Address,
}

fn setup() -> Fixture {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().with_mut(|l| l.timestamp = NOW);
    let id = env.register(AgentPolicy, ());
    let client = AgentPolicyClient::new(&env, &id);
    Fixture {
        owner: Address::generate(&env),
        agent: Address::generate(&env),
        merchant: Address::generate(&env),
        stranger: Address::generate(&env),
        env,
        client,
    }
}

fn grant(f: &Fixture) -> u64 {
    // per-payment 100, daily 250, merchant only, expires in 7 days
    f.client.grant(
        &f.owner,
        &f.agent,
        &100,
        &250,
        &vec![&f.env, f.merchant.clone()],
        &(NOW + 7 * DAY_SECS),
    )
}

#[test]
fn spend_inside_policy_ok_and_tracks_daily() {
    let f = setup();
    let id = grant(&f);
    assert_eq!(f.client.record_spend(&f.agent, &id, &f.merchant, &100), 150);
    assert_eq!(f.client.record_spend(&f.agent, &id, &f.merchant, &100), 50);
    let cap = f.client.get_capability(&id);
    assert_eq!(cap.spent_today, 200);
    assert!(!cap.revoked);
}

#[test]
fn over_per_payment_cap_refused() {
    let f = setup();
    let id = grant(&f);
    assert_eq!(
        f.client.try_record_spend(&f.agent, &id, &f.merchant, &101),
        Err(Ok(Error::OverPerPaymentCap))
    );
    assert_eq!(f.client.get_capability(&id).spent_today, 0);
}

#[test]
fn over_daily_cap_refused() {
    let f = setup();
    let id = grant(&f);
    f.client.record_spend(&f.agent, &id, &f.merchant, &100);
    f.client.record_spend(&f.agent, &id, &f.merchant, &100);
    assert_eq!(
        f.client.try_record_spend(&f.agent, &id, &f.merchant, &51),
        Err(Ok(Error::OverDailyCap))
    );
}

#[test]
fn non_allowlisted_recipient_refused() {
    let f = setup();
    let id = grant(&f);
    assert_eq!(
        f.client.try_record_spend(&f.agent, &id, &f.stranger, &10),
        Err(Ok(Error::RecipientNotAllowed))
    );
}

#[test]
fn revoked_capability_refuses_everything() {
    let f = setup();
    let id = grant(&f);
    f.client.revoke(&f.owner, &id);
    assert_eq!(
        f.client.try_record_spend(&f.agent, &id, &f.merchant, &10),
        Err(Ok(Error::Revoked))
    );
    assert_eq!(
        f.client.try_check(&id, &f.merchant, &10),
        Err(Ok(Error::Revoked))
    );
}

#[test]
fn expired_capability_refused() {
    let f = setup();
    let id = grant(&f);
    f.env
        .ledger()
        .with_mut(|l| l.timestamp = NOW + 7 * DAY_SECS);
    assert_eq!(
        f.client.try_record_spend(&f.agent, &id, &f.merchant, &10),
        Err(Ok(Error::Expired))
    );
}

#[test]
fn only_owner_can_revoke_only_agent_can_spend() {
    let f = setup();
    let id = grant(&f);
    assert_eq!(
        f.client.try_revoke(&f.stranger, &id),
        Err(Ok(Error::NotOwner))
    );
    assert_eq!(
        f.client.try_record_spend(&f.stranger, &id, &f.merchant, &10),
        Err(Ok(Error::NotAgent))
    );
}

#[test]
fn daily_spend_resets_next_day() {
    let f = setup();
    let id = grant(&f);
    f.client.record_spend(&f.agent, &id, &f.merchant, &100);
    f.client.record_spend(&f.agent, &id, &f.merchant, &100);
    f.env.ledger().with_mut(|l| l.timestamp = NOW + DAY_SECS);
    // check() sees reset; record_spend persists it
    assert_eq!(f.client.try_check(&id, &f.merchant, &100), Ok(Ok(())));
    assert_eq!(f.client.record_spend(&f.agent, &id, &f.merchant, &100), 150);
}

#[test]
fn invalid_grants_rejected() {
    let f = setup();
    let allow = vec![&f.env, f.merchant.clone()];
    // daily < per-payment
    assert_eq!(
        f.client
            .try_grant(&f.owner, &f.agent, &200, &100, &allow, &(NOW + DAY_SECS)),
        Err(Ok(Error::InvalidCap))
    );
    // empty allowlist
    assert_eq!(
        f.client.try_grant(
            &f.owner,
            &f.agent,
            &100,
            &250,
            &vec![&f.env],
            &(NOW + DAY_SECS)
        ),
        Err(Ok(Error::EmptyAllowlist))
    );
    // expiry in past
    assert_eq!(
        f.client
            .try_grant(&f.owner, &f.agent, &100, &250, &allow, &(NOW - 1)),
        Err(Ok(Error::ExpiryInPast))
    );
    // unknown id
    assert_eq!(
        f.client.try_check(&999, &f.merchant, &10),
        Err(Ok(Error::NotFound))
    );
}
