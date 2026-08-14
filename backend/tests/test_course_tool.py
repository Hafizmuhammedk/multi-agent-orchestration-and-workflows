import unittest

from tests.support import configure_test_environment

configure_test_environment()
from unittest.mock import patch

from app.tools.course_tool import (
    _find_course_record,
    direct_airtable_course_information_response,
    direct_airtable_course_response,
)


class DirectCourseResponseTests(unittest.TestCase):
    def test_airtable_full_names_match_short_agent_slugs(self):
        records = [
            {"Course Name": "Artificial Intelligence & Data Science", "Status": "Active"},
            {"Course Name": "Artificial Intelligence & Machine Learning", "Status": "Active"},
        ]

        self.assertEqual(
            _find_course_record(records, "ai-and-data-science"),
            records[0],
        )
        self.assertEqual(
            _find_course_record(records, "ai-and-machine-learning"),
            records[1],
        )
    @patch("app.tools.course_tool.get_all_courses")
    def test_general_course_list_request_uses_airtable_directly(self, get_courses):
        get_courses.return_value = "### AI and ML\n\ndescription: AI course"

        response = direct_airtable_course_response("Which courses are providing?")

        self.assertIn("Alex here", response)
        self.assertIn("AI and ML", response)
        get_courses.assert_called_once()

    @patch("app.tools.course_tool.get_all_courses")
    def test_common_course_misspelling_still_gets_course_list(self, get_courses):
        get_courses.return_value = "### Web Development"

        response = direct_airtable_course_response(
            "What couses are available and what are the fees?"
        )

        self.assertIn("Web Development", response)
        get_courses.assert_called_once()

    @patch("app.tools.course_tool.get_all_courses")
    def test_personalized_guidance_still_uses_alex_agent(self, get_courses):
        response = direct_airtable_course_response("Help me choose what to study")

        self.assertIsNone(response)
        get_courses.assert_not_called()

    @patch("app.tools.course_tool.get_all_courses")
    def test_specific_course_question_still_uses_alex_agent(self, get_courses):
        response = direct_airtable_course_response(
            "Tell me about the AI and Data Science course curriculum"
        )

        self.assertIsNone(response)
        get_courses.assert_not_called()

    @patch("app.tools.course_tool.get_records")
    def test_mixed_request_gets_specific_verified_course_detail(self, get_records):
        get_records.return_value = [
            {
                "Course Name": "Artificial Intelligence & Data Science",
                "Description": "Learn applied AI and data science.",
                "Status": "Active",
            },
            {
                "Course Name": "Web Development",
                "Description": "Learn frontend and backend development.",
                "Status": "Active",
            },
        ]

        response = direct_airtable_course_information_response(
            "Tell me about the AI and Data Science course and its fee"
        )

        self.assertIn("Alex here", response)
        self.assertIn("Learn applied AI and data science.", response)
        self.assertNotIn("frontend and backend", response)

    @patch("app.tools.course_tool.get_records")
    def test_ambiguous_course_name_asks_for_exact_title(self, get_records):
        get_records.return_value = [
            {
                "Course Name": "Artificial Intelligence & Data Science",
                "Aliases": "AI",
                "Status": "Active",
            },
            {
                "Course Name": "Artificial Intelligence & Machine Learning",
                "Aliases": "AI",
                "Status": "Active",
            },
        ]

        response = direct_airtable_course_information_response(
            "Tell me about the AI course and its fee"
        )

        self.assertIn("confirm the exact course title", response)


if __name__ == "__main__":
    unittest.main()
