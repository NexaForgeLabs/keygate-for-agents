// Standalone demo x402 API (same logic as wallet/api/price.js for Vercel).
import http from "node:http";
import handler from "../wallet/api/price.js";
http.createServer(async (req,res)=>{
  const chunks=[]; for await (const c of req) chunks.push(c);
  const shim={status(c){this.code=c;return this},setHeader(k,v){res.setHeader(k,v)},
    json(o){res.writeHead(this.code||200,{"content-type":"application/json"});res.end(JSON.stringify(o))}};
  await handler(req,shim);
}).listen(process.env.PORT||4021,()=>console.log("x402 demo API on",process.env.PORT||4021));
