import unittest
from unittest.mock import patch

<<<<<<< HEAD
from app.tools.course_tool import direct_airtable_course_response


class DirectCourseResponseTests(unittest.TestCase):
=======
from app.tools.course_tool import _find_course_record, direct_airtable_course_response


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
>>>>>>> d1273729262c870f9c7c37034f30aba4d925fa04
    @patch("app.tools.course_tool.get_all_courses")
    def test_general_course_list_request_uses_airtable_directly(self, get_courses):
        get_courses.return_value = "### AI and ML\n\ndescription: AI course"

        response = direct_airtable_course_response("Which courses are providing?")

        self.assertIn("Alex here", response)
        self.assertIn("AI and ML", response)
        get_courses.assert_called_once()

    @patch("app.tools.course_tool.get_all_courses")
    def test_personalized_guidance_still_uses_alex_agent(self, get_courses):
        response = direct_airtable_course_response("Help me choose what to study")

        self.assertIsNone(response)
        get_courses.assert_not_called()

<<<<<<< HEAD
=======
    @patch("app.tools.course_tool.get_all_courses")
    def test_specific_course_question_still_uses_alex_agent(self, get_courses):
        response = direct_airtable_course_response(
            "Tell me about the AI and Data Science course curriculum"
        )

        self.assertIsNone(response)
        get_courses.assert_not_called()

>>>>>>> d1273729262c870f9c7c37034f30aba4d925fa04

if __name__ == "__main__":
    unittest.main()
