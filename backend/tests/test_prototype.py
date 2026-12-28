import asyncio
import unittest
from fastapi import HTTPException
from app import main

class AuthAndVerificationTests(unittest.TestCase):
    def setUp(self):
        main.SEEN_SERIALS.clear()
        self.consumer = {"sub":"u-consumer", "name":"Aarav Mehta", "role":"consumer"}

    def test_demo_login_issues_signed_session(self):
        result = main.login(main.LoginBody(email="consumer@meditrace.demo", password="demo123", role="consumer"))
        self.assertEqual(result["user"]["role"], "consumer")
        self.assertEqual(main.read_token(result["access_token"])["sub"], "u-consumer")

    def test_wrong_password_is_rejected(self):
        with self.assertRaises(HTTPException) as ex:
            main.login(main.LoginBody(email="consumer@meditrace.demo", password="wrong", role="consumer"))
        self.assertEqual(ex.exception.status_code, 401)

    def test_exact_demo_alert_match(self):
        result = main.verify(main.VerifyBody(product_name="Cefarin 500", manufacturer="Northstar Remedies", batch_number="CF24019"), self.consumer)
        self.assertEqual(result["alert_status"], "MATCH")
        self.assertEqual(result["status"], "SUSPICIOUS PACKAGE")

    def test_near_match_is_separate_from_not_listed(self):
        result = main.verify(main.VerifyBody(product_name="Cefarin 500", manufacturer="Northstar Remedies", batch_number="CF24018"), self.consumer)
        self.assertEqual(result["alert_status"], "NEAR MATCH")

    def test_unlisted_always_includes_required_disclaimer(self):
        result = main.verify(main.VerifyBody(batch_number="ZZ991100"), self.consumer)
        self.assertEqual(result["alert_status"], "NOT LISTED")
        self.assertEqual(result["disclaimer"], "This batch was not found in the available alert database. This does not establish that the medicine is safe or approved.")

    def test_expiry_is_checked(self):
        result = main.verify(main.VerifyBody(product_name="Cefarin 500", batch_number="CF-OTHER", expiry_date="2020-01-01"), self.consumer)
        self.assertEqual(result["status"], "EXPIRED")
        self.assertTrue(any("expiry date has passed" in x.lower() for x in result["findings"]))

    def test_package_signature_and_repeated_serial(self):
        payload = {"product_id":"med-001", "product_name":"Cefarin 500", "manufacturer":"Northstar Remedies", "batch_number":"CF25071", "serial_number":"PKG-TEST-0001", "expiry_date":"2027-12-31", "issuer":"u-manufacturer"}
        raw = main.signed_package(payload)
        parsed, valid = main.parse_package(raw)
        self.assertEqual(parsed, payload)
        self.assertTrue(valid)
        first = main.verify(main.VerifyBody(qr_payload=raw), self.consumer)
        second = main.verify(main.VerifyBody(qr_payload=raw), self.consumer)
        self.assertTrue(any("signature is valid" in x.lower() for x in first["findings"]))
        self.assertEqual(second["status"], "SUSPICIOUS PACKAGE")

    def test_role_guard_blocks_wrong_role(self):
        guard = main.require_roles("admin")
        with self.assertRaises(HTTPException) as ex:
            asyncio.run(guard(user=self.consumer))
        self.assertEqual(ex.exception.status_code, 403)

if __name__ == "__main__":
    unittest.main(verbosity=2)
