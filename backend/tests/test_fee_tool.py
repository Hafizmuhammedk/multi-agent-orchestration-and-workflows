import unittest

from app.tools.fees_tool import _is_all_fees_query


class FeeIntentTests(unittest.TestCase):
    def test_specific_what_question_is_not_all_fees(self):
        self.assertFalse(_is_all_fees_query("What is the AI and ML course fee?"))

    def test_explicit_all_fee_requests_are_detected(self):
        for message in (
            "Show all course fees",
            "List every available price",
            "Share fees for all courses",
        ):
            with self.subTest(message=message):
                self.assertTrue(_is_all_fees_query(message))


if __name__ == "__main__":
    unittest.main()
