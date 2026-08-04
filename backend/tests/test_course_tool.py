import unittest
from unittest.mock import patch

from app.tools.course_tool import direct_airtable_course_response


class DirectCourseResponseTests(unittest.TestCase):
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


if __name__ == "__main__":
    unittest.main()
