import 'dotenv/config';
import http from 'node:http';
import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import grpc from '@grpc/grpc-js';
import { connect, hash, signers } from '@hyperledger/fabric-gateway';

const port = Number(process.env.FABRIC_BRIDGE_PORT ?? 8091);
const token = process.env.MEDTRACE_FABRIC_BRIDGE_TOKEN;
const channelName = process.env.FABRIC_CHANNEL ?? 'mychannel';
const chaincodeName = process.env.FABRIC_CHAINCODE ?? 'meditrace';
const mspId = process.env.FABRIC_MSP_ID ?? 'Org1MSP';
const peerEndpoint = process.env.FABRIC_PEER_ENDPOINT ?? 'localhost:7051';
const peerHostAlias = process.env.FABRIC_PEER_HOST_ALIAS ?? 'localhost';
const tlsCertPath = process.env.FABRIC_TLS_CERT_PATH;
const identityCertPath = process.env.FABRIC_IDENTITY_CERT_PATH;
const privateKeyPath = process.env.FABRIC_PRIVATE_KEY_PATH;

function required(name, value) {
  if (!value) throw new Error(`${name} is required`);
  return value;
}

async function withContract(operation) {
  const tlsCert = await fs.readFile(required('FABRIC_TLS_CERT_PATH', tlsCertPath));
  const identity = await fs.readFile(required('FABRIC_IDENTITY_CERT_PATH', identityCertPath));
  const privateKey = crypto.createPrivateKey(await fs.readFile(required('FABRIC_PRIVATE_KEY_PATH', privateKeyPath)));
  const client = new grpc.Client(required('FABRIC_PEER_ENDPOINT', peerEndpoint), grpc.credentials.createSsl(tlsCert), {
    'grpc.ssl_target_name_override': peerHostAlias,
  });
  const gateway = connect({
    client,
    identity: { mspId, credentials: identity },
    signer: signers.newPrivateKeySigner(privateKey),
    hash: hash.sha256,
  });
  try {
    const contract = gateway.getNetwork(channelName).getContract(chaincodeName);
    return await operation(contract);
  } finally {
    gateway.close();
    client.close();
  }
}

async function readBody(request) {
  let body = '';
  for await (const chunk of request) {
    body += chunk;
    if (body.length > 8192) throw new Error('request too large');
  }
  return body ? JSON.parse(body) : {};
}

const server = http.createServer(async (request, response) => {
  response.setHeader('content-type', 'application/json');
  if (request.url === '/health' && request.method === 'GET') {
    try {
      if (!token) throw new Error('bridge token is missing');
      const result = await withContract((contract) => contract.evaluateTransaction('Ping'));
      response.writeHead(200).end(JSON.stringify({ ok: result.toString('utf8') === 'ok', ledger: 'reachable' }));
    } catch (error) {
      response.writeHead(503).end(JSON.stringify({ ok: false, ledger: 'unreachable', error: error instanceof Error ? error.message : 'Fabric request failed' }));
    }
    return;
  }
  if (!token || request.headers.authorization !== `Bearer ${token}`) {
    response.writeHead(401).end(JSON.stringify({ error: 'unauthorized' }));
    return;
  }
  try {
    const body = await readBody(request);
    if (request.url === '/anchor' && request.method === 'POST') {
      const eventId = String(body.eventId ?? '');
      const eventHash = String(body.eventHash ?? '');
      if (!eventId || !/^[a-f0-9]{64}$/.test(eventHash)) throw new Error('invalid eventId or eventHash');
      const result = await withContract((contract) => contract.submitTransaction('AnchorAudit', eventId, eventHash));
      response.writeHead(200).end(JSON.stringify({ ok: true, eventId, eventHash, result: result.toString('utf8') }));
      return;
    }
    if (request.url === '/verify' && request.method === 'POST') {
      const eventId = String(body.eventId ?? '');
      const expectedHash = String(body.eventHash ?? '');
      if (!eventId || !/^[a-f0-9]{64}$/.test(expectedHash)) throw new Error('invalid eventId or eventHash');
      const result = await withContract((contract) => contract.evaluateTransaction('ReadAuditAnchor', eventId));
      const anchor = JSON.parse(result.toString('utf8'));
      response.writeHead(200).end(JSON.stringify({ ok: true, anchored: anchor.eventHash === expectedHash, anchor }));
      return;
    }
    response.writeHead(404).end(JSON.stringify({ error: 'not found' }));
  } catch (error) {
    response.writeHead(502).end(JSON.stringify({ error: error instanceof Error ? error.message : 'Fabric request failed' }));
  }
});

server.listen(port, '127.0.0.1', () => console.log(`MediTrace Fabric bridge listening on 127.0.0.1:${port}`));


