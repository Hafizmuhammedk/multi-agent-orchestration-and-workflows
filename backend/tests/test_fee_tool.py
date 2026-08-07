import unittest

from tests.support import configure_test_environment

configure_test_environment()

from app.tools.fees_tool import (
    _contains_course_name,
    _course_key,
    _is_all_fees_query,
)


class FeeIntentTests(unittest.TestCase):
    def test_specific_what_question_is_not_all_fees(self):
        self.assertFalse(_is_all_fees_query("What is the AI and ML course fee?"))

    def test_specific_course_match_ignores_trailing_punctuation(self):
        query = _course_key(
            "What is the fee for Artificial Intelligence and Machine Learning?"
        )
        candidate = _course_key("Artificial Intelligence & Machine Learning")

        self.assertTrue(_contains_course_name(query, candidate))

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
