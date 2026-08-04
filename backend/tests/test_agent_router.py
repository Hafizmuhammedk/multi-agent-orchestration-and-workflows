import unittest

from app.services.agent_router import route_agent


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
<<<<<<< HEAD
=======
            "Book a counselling call",
            "Please reach out to me",
>>>>>>> d1273729262c870f9c7c37034f30aba4d925fa04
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
<<<<<<< HEAD
=======
            "give students details",
            "give me Student 012 details",
>>>>>>> d1273729262c870f9c7c37034f30aba4d925fa04
        ):
            with self.subTest(message=message):
                self.assertEqual(route_agent(message), "Alex")

    def test_uploaded_document_requests_route_to_ethan(self):
        for message in (
            "Summarize the uploaded PDF",
            "What does my attachment say?",
            "Find the fee stated in this document",
            "Can you explain this report?",
<<<<<<< HEAD
=======
            "What does the brochure say?",
            "Review my resume",
>>>>>>> d1273729262c870f9c7c37034f30aba4d925fa04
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
<<<<<<< HEAD
=======
        self.assertEqual(route_agent("give me Student 012 details", "Ethan"), "Alex")
>>>>>>> d1273729262c870f9c7c37034f30aba4d925fa04

    def test_general_or_unclear_requests_default_to_alex(self):
        self.assertEqual(route_agent("Hello"), "Alex")
        self.assertEqual(route_agent("Can you help me?"), "Alex")


if __name__ == "__main__":
    unittest.main()
