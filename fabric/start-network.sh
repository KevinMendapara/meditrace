#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SAMPLES_DIR="${FABRIC_SAMPLES_PATH:-${ROOT_DIR}/fabric-samples}"
NETWORK_DIR="${SAMPLES_DIR}/test-network"
CHAINCODE_DIR="${ROOT_DIR}/fabric/chaincode/meditrace"

if [[ ! -x "${NETWORK_DIR}/network.sh" ]]; then
  echo "Fabric samples not found. Set FABRIC_SAMPLES_PATH to your fabric-samples checkout." >&2
  exit 1
fi

cd "${NETWORK_DIR}"
./network.sh up createChannel -ca
./network.sh deployCC -ccn meditrace -ccp "${CHAINCODE_DIR}" -ccl go

echo "MediTrace Fabric dev network is up on channel mychannel with chaincode meditrace."
echo "Configure and start fabric/gateway-bridge using .env.example before enabling the backend bridge."
