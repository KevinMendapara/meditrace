package main

import (
	"encoding/hex"
	"encoding/json"
	"fmt"
	"strings"

	"github.com/hyperledger/fabric-contract-api-go/contractapi"
)

type SmartContract struct { contractapi.Contract }

type AuditAnchor struct {
	DocType string `json:"docType"`
	EventID string `json:"eventId"`
	EventHash string `json:"eventHash"`
}

func (s *SmartContract) Ping(ctx contractapi.TransactionContextInterface) string { return "ok" }

// AnchorAudit stores only the immutable audit event identifier and SHA-256 digest.
func (s *SmartContract) AnchorAudit(ctx contractapi.TransactionContextInterface, eventID string, eventHash string) error {
	if strings.TrimSpace(eventID) == "" || len(eventID) > 128 {
		return fmt.Errorf("event ID must contain 1-128 characters")
	}
	if len(eventHash) != 64 {
		return fmt.Errorf("event hash must be a 64-character SHA-256 hex digest")
	}
	decoded, err := hex.DecodeString(eventHash)
	if err != nil || len(decoded) != 32 || strings.ToLower(eventHash) != eventHash {
		return fmt.Errorf("event hash must be lowercase hexadecimal SHA-256")
	}
	key, err := ctx.GetStub().CreateCompositeKey("audit-anchor", []string{eventID})
	if err != nil { return err }
	prior, err := ctx.GetStub().GetState(key)
	if err != nil { return err }
	if prior != nil {
		var existing AuditAnchor
		if err := json.Unmarshal(prior, &existing); err != nil { return err }
		if existing.EventHash == eventHash { return nil }
		return fmt.Errorf("event ID is already anchored to a different hash")
	}
	anchor := AuditAnchor{DocType: "audit-anchor", EventID: eventID, EventHash: eventHash}
	encoded, err := json.Marshal(anchor)
	if err != nil { return err }
	return ctx.GetStub().PutState(key, encoded)
}

func (s *SmartContract) ReadAuditAnchor(ctx contractapi.TransactionContextInterface, eventID string) (*AuditAnchor, error) {
	key, err := ctx.GetStub().CreateCompositeKey("audit-anchor", []string{eventID})
	if err != nil { return nil, err }
	encoded, err := ctx.GetStub().GetState(key)
	if err != nil { return nil, err }
	if encoded == nil { return nil, fmt.Errorf("audit anchor %q does not exist", eventID) }
	var anchor AuditAnchor
	if err := json.Unmarshal(encoded, &anchor); err != nil { return nil, err }
	return &anchor, nil
}

func main() {
	chaincode, err := contractapi.NewChaincode(&SmartContract{})
	if err != nil { panic(err) }
	if err := chaincode.Start(); err != nil { panic(err) }
}


