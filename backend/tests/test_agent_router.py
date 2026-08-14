import unittest

from tests.support import configure_test_environment

configure_test_environment()

from app.services.agent_router import is_mixed_course_fee_request, route_agent


class AgentRouterTests(unittest.TestCase):
    def test_financial_requests_route_to_simon(self):
        for message in (
            "What is the AI course fee?",
            "Do you offer EMI?",
            "I want a callback",
            "What is the refund policy?",
            "How much is it?",
            "Is it affordable for my budget?",
            "Please have someone call me",
            "Book a counselling call",
            "Please reach out to me",
        ):
            with self.subTest(message=message):
                self.assertEqual(route_agent(message), "Simon")

    def test_course_requests_route_to_alex(self):
        for message in (
            "What courses are available?",
            "Tell me about admissions",
            "Which learning path should I choose?",
            "When is the next batch?",
            "I want to learn web development",
            "Help me choose what to study",
            "Am I eligible to apply?",
            "give students details",
            "give me Student 012 details",
        ):
            with self.subTest(message=message):
                self.assertEqual(route_agent(message), "Alex")

    def test_uploaded_document_requests_route_to_ethan(self):
        for message in (
            "Summarize the uploaded PDF",
            "What does my attachment say?",
            "Find the fee stated in this document",
            "Can you explain this report?",
            "What does the brochure say?",
            "Review my resume",
        ):
            with self.subTest(message=message):
                self.assertEqual(route_agent(message), "Ethan")

    def test_short_followups_stay_with_previous_specialist(self):
        self.assertEqual(route_agent("What about that?", "Simon"), "Simon")
        self.assertEqual(route_agent("Yes, go ahead", "Simon"), "Simon")
        self.assertEqual(route_agent("Explain it", "Ethan"), "Ethan")
        self.assertEqual(route_agent("Which one is best?", "Alex"), "Alex")

    def test_explicit_new_intent_overrides_previous_specialist(self):
        self.assertEqual(route_agent("Show my uploaded PDF", "Simon"), "Ethan")
        self.assertEqual(route_agent("What is the course fee?", "Ethan"), "Simon")
        self.assertEqual(route_agent("Tell me about admissions", "Simon"), "Alex")
        self.assertEqual(route_agent("give me Student 012 details", "Ethan"), "Alex")

    def test_general_or_unclear_requests_default_to_alex(self):
        self.assertEqual(route_agent("Hello"), "Alex")
        self.assertEqual(route_agent("Can you help me?"), "Alex")

    def test_explicit_course_information_and_fee_request_is_mixed(self):
        for message in (
            "Tell me about the AI and Data Science course and its fee",
            "Compare the Web Development curriculum and fee",
            "What courses are available and what are their fees?",
            "Fee and course",
            "Course and fee",
            "I need the course details plus the price",
            "Share the price with the course information",
            "What will I learn in Web Development and how much does it cost?",
            "Give me the syllabus and pricing for Web Development",
            "Tell me about Web Development and its charges",
            "Couse & fee for Web Development",
        ):
            with self.subTest(message=message):
                self.assertTrue(is_mixed_course_fee_request(message))

    def test_plain_fee_and_pdf_fee_requests_are_not_mixed(self):
        for message in (
            "What is the AI course fee?",
            "Give me the fee details for the Web Development course",
            "What is the course price?",
            "Find the course fee in my uploaded PDF",
            "Do you offer EMI for the course?",
            "What courses are available?",
            "Tell me about the Web Development curriculum",
        ):
            with self.subTest(message=message):
                self.assertFalse(is_mixed_course_fee_request(message))


if __name__ == "__main__":
    unittest.main()
