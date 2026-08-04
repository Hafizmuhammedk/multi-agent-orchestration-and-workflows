import unittest
from unittest.mock import AsyncMock, Mock, patch

from agno.run.agent import RunContentEvent

from app.schemas.chat import Agent
from app.services.ai_service import (
    AGENTS_BY_NAME,
    AIService,
    _dedupe_repeated_opening,
    _direct_student_record_response,
    _guard_response_for_agent,
    _is_cacheable_customer_request,
    _resolve_stream_opening,
    iter_response_chunks,
)


class _StreamingSpecialist:
    async def arun(self, *args, **kwargs):
        for chunk in ("first ", "second"):
            yield RunContentEvent(content=chunk)


class AgentResponseGuardTests(unittest.TestCase):
    @patch("app.services.ai_service.guard_financial_response")
    def test_course_response_is_not_replaced_by_financial_guard(self, guard):
        alex = Agent(id="course-advisor", name="Alex", role="Course Advisor")
        response = "We offer 3 learning paths, including a 6-month program."

        self.assertEqual(
            _guard_response_for_agent("Help me choose what to study", response, alex),
            response,
        )
        guard.assert_not_called()

    @patch("app.services.ai_service.guard_financial_response")
    def test_pdf_response_is_not_replaced_by_financial_guard(self, guard):
        ethan = Agent(id="web-mentor", name="Ethan", role="PDF RAG Agent")
        response = "The document mentions a 12-month period."

        self.assertEqual(
            _guard_response_for_agent("What does the PDF say?", response, ethan),
            response,
        )
        guard.assert_not_called()

    @patch("app.services.ai_service.guard_financial_response")
    def test_simon_response_is_still_validated(self, guard):
        simon = Agent(
            id="financial-manager",
            name="Simon",
            role="Financial Manager",
        )
        guard.return_value = ("Official Airtable fee response", True)

        result = _guard_response_for_agent("How much is it?", "INR 123", simon)

        self.assertEqual(result, "Official Airtable fee response")
        guard.assert_called_once_with("How much is it?", "INR 123")


class StudentRecordRequestTests(unittest.TestCase):
    def test_student_record_requests_are_not_cacheable(self):
        self.assertFalse(_is_cacheable_customer_request("give students details"))
        self.assertFalse(_is_cacheable_customer_request("give me Student 012 details"))

    def test_student_record_request_has_direct_alex_response(self):
        response = _direct_student_record_response("give me Student 012 details")

        self.assertIsNotNone(response)
        self.assertIn("Alex here", response)
        self.assertIn("student records", response)


class IncrementalStreamingTests(unittest.IsolatedAsyncioTestCase):
    @patch("app.services.ai_service.direct_airtable_course_response")
    @patch("app.services.ai_service.direct_airtable_fee_response")
    async def test_stream_returns_cache_before_airtable(self, fee, course):
        service = AIService()
        alex = Agent(id="course-advisor", name="Alex", role="Course Advisor")
        service.get_cached_response = lambda *args: ("Cached response", alex)

        events = [
            event
            async for event in service.stream(
                "Which courses are providing?",
                "test-session",
            )
        ]

        self.assertEqual(events, [("Cached response", None), ("", alex)])
        fee.assert_not_called()
        course.assert_not_called()

    @patch("app.services.ai_service.direct_airtable_course_response")
    @patch("app.services.ai_service.direct_airtable_fee_response")
    async def test_chat_returns_cache_before_airtable(self, fee, course):
        service = AIService()
        alex = Agent(id="course-advisor", name="Alex", role="Course Advisor")
        service.get_cached_response = lambda *args: ("Cached response", alex)

        response, agent = await service.chat(
            "Which courses are providing?",
            "test-session",
        )

        self.assertEqual(response, "Cached response")
        self.assertEqual(agent, alex)
        fee.assert_not_called()
        course.assert_not_called()

    @patch("app.services.ai_service.direct_airtable_course_response")
    @patch("app.services.ai_service.direct_airtable_fee_response")
    async def test_student_record_request_uses_direct_alex_response(self, fee, course):
        service = AIService()
        service.set_session_agent = Mock()
        service.get_cached_response = lambda *args: None

        events = [
            event
            async for event in service.stream(
                "give me Student 012 details",
                "test-session",
            )
        ]

        response = "".join(chunk for chunk, _ in events)
        self.assertIn("Alex here", response)
        self.assertEqual(events[-1], ("", AGENTS_BY_NAME["Alex"]))
        service.set_session_agent.assert_called_once_with(
            "test-session",
            AGENTS_BY_NAME["Alex"],
        )
        fee.assert_not_called()
        course.assert_not_called()

    @patch("app.services.ai_service.direct_airtable_fee_response")
    async def test_direct_simon_response_is_cached(self, fee):
        fee.return_value = "A" * 70
        service = AIService()
        service.set_session_agent = lambda *args: None
        service.get_cached_response = lambda *args: None
        service.set_cached_response = Mock()

        events = [
            event
            async for event in service.stream(
                "What is the fee?",
                "test-session",
                context_fingerprint="abc",
            )
        ]

        self.assertEqual([len(chunk) for chunk, _ in events[:-1]], [32, 32, 6])
        self.assertEqual(events[-1], ("", AGENTS_BY_NAME["Simon"]))
        service.set_cached_response.assert_called_once_with(
            "What is the fee?",
            "test-session",
            "abc",
            "A" * 70,
            AGENTS_BY_NAME["Simon"],
        )

    @patch("app.services.ai_service.direct_airtable_course_response", return_value=None)
    @patch("app.services.ai_service.direct_airtable_fee_response", return_value=None)
    async def test_alex_chunks_are_yielded_incrementally(self, _fee, _course):
        service = AIService()
        alex = Agent(id="course-advisor", name="Alex", role="Course Advisor")
        service.select_agent = lambda message, session_id: alex
        service._get_specialist = AsyncMock(return_value=_StreamingSpecialist())
        service.get_cached_response = lambda *args: None
        service.set_session_agent = lambda *args: None
        service.set_cached_response = lambda *args: None

        events = [
            event
            async for event in service.stream(
                "Help me choose what to study",
                "test-session",
            )
        ]

        self.assertEqual(
            events,
            [("first ", None), ("second", None), ("", alex)],
        )

    @patch(
        "app.services.ai_service.direct_airtable_fee_response",
        return_value="A" * 70,
    )
    async def test_direct_simon_response_is_split_into_chunks(self, _fee):
        service = AIService()
        service.set_session_agent = lambda *args: None
        service.get_cached_response = lambda *args: None

        events = [
            event
            async for event in service.stream(
                "What is the fee?",
                "test-session",
            )
        ]

        self.assertEqual([len(chunk) for chunk, _ in events[:-1]], [32, 32, 6])
        self.assertEqual(events[-1], ("", AGENTS_BY_NAME["Simon"]))


class ResponseChunkTests(unittest.TestCase):
    def test_chunking_preserves_exact_response(self):
        response = "Line one.\n\nLine two with markdown content."
        chunks = list(iter_response_chunks(response))

        self.assertGreater(len(chunks), 1)
        self.assertEqual("".join(chunks), response)

    def test_identical_agent_opening_is_not_repeated(self):
        response = (
            "Alex here, our Course Advisor - happy to help:\n"
            "Alex here, our Course Advisor - happy to help:\n"
            "Based on your interests, consider Web Development."
        )

        self.assertEqual(
            _dedupe_repeated_opening(response),
            "Alex here, our Course Advisor - happy to help:\n"
            "Based on your interests, consider Web Development.",
        )

    def test_varied_alex_identity_is_not_repeated(self):
        response = (
            "Alex here, our Course Advisor — happy to help:\n"
            "Alex here, our Course Advisor — I recommend Web Development."
        )

        self.assertEqual(
            _dedupe_repeated_opening(response),
            "Alex here, our Course Advisor — happy to help:\n"
            "I recommend Web Development.",
        )

    def test_long_single_line_opening_does_not_block_streaming(self):
        opening = "Alex here, " + "A" * 100

        resolved, is_resolved = _resolve_stream_opening(opening)

        self.assertTrue(is_resolved)
        self.assertEqual(resolved, opening)


if __name__ == "__main__":
    unittest.main()
