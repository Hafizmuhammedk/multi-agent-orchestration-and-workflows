import unittest

from tests.support import configure_test_environment

configure_test_environment()
from unittest.mock import AsyncMock, Mock, patch

from agno.run.agent import RunContentEvent

from app.schemas.chat import Agent
from app.services.ai_service import (
    AGENTS_BY_NAME,
    AIService,
    _dedupe_repeated_opening,
    _direct_greeting_response,
    _direct_student_record_response,
    _guard_response_for_agent,
    _is_cacheable_customer_request,
    _resolve_stream_opening,
    STREAM_WORDS_PER_CHUNK,
    iter_response_chunks,
)

WORD_CHUNK_RESPONSE = (
    "The verified course fee is available from Airtable for this specific program."
)


class _StreamingSpecialist:
    async def arun(self, *args, **kwargs):
        for chunk in ("first ", "second ", "third ", "fourth"):
            yield RunContentEvent(content=chunk)


class AgentResponseGuardTests(unittest.IsolatedAsyncioTestCase):

    @patch(
        "app.services.ai_service.direct_airtable_course_information_response",
        return_value="Alex verified course details",
    )
    @patch(
        "app.services.ai_service.direct_airtable_fee_response",
        return_value="Simon verified fee details",
    )
    async def test_mixed_request_combines_alex_and_simon_sections(
        self,
        _fee,
        _course,
    ):
        service = AIService()

        response = await service._direct_mixed_advisor_response(
            "Tell me about the Web Development curriculum and fee"
        )

        self.assertIn("### Alex — Course Advisor", response)
        self.assertIn("Alex verified course details", response)
        self.assertIn("### Simon — Financial Manager", response)
        self.assertIn("Simon verified fee details", response)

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


class DirectGreetingTests(unittest.TestCase):
    def test_plain_greeting_has_an_immediate_alex_response(self):
        response = _direct_greeting_response("Hello!")

        self.assertIsNotNone(response)
        self.assertIn("Alex here", response)

    def test_greeting_with_a_question_still_uses_the_agent(self):
        self.assertIsNone(
            _direct_greeting_response("Hello, which course should I choose?")
        )


class IncrementalStreamingTests(unittest.IsolatedAsyncioTestCase):
    async def test_chat_uses_combined_path_before_single_agent_routing(self):
        service = AIService()
        service.get_cached_response = lambda *args: None
        service._direct_mixed_advisor_response = AsyncMock(
            return_value="Combined Alex and Simon response"
        )
        service.select_agent = Mock(side_effect=AssertionError("should not route"))
        service.set_session_agent = Mock()
        service.set_cached_response = Mock()

        response, agent = await service._chat(
            "Tell me about the Web Development curriculum and fee",
            "mixed-session",
            context_fingerprint="mixed-context",
        )

        self.assertEqual(response, "Combined Alex and Simon response")
        self.assertEqual(agent, AGENTS_BY_NAME["Simon"])
        service.select_agent.assert_not_called()
        service.set_session_agent.assert_called_once_with(
            "mixed-session",
            AGENTS_BY_NAME["Simon"],
        )
        service.set_cached_response.assert_called_once_with(
            "Tell me about the Web Development curriculum and fee",
            "mixed-session",
            "mixed-context",
            "Combined Alex and Simon response",
            AGENTS_BY_NAME["Simon"],
            "local",
        )

    async def test_stream_uses_combined_path_before_single_agent_routing(self):
        service = AIService()
        service.get_cached_response = lambda *args: None
        service._direct_mixed_advisor_response = AsyncMock(
            return_value="Combined Alex and Simon response"
        )
        service.select_agent = Mock(side_effect=AssertionError("should not route"))
        service.set_session_agent = Mock()
        service.set_cached_response = Mock()

        events = [
            event
            async for event in service._stream(
                "Tell me about the Web Development curriculum and fee",
                "mixed-session",
            )
        ]

        self.assertEqual(
            "".join(chunk for chunk, _ in events[:-1]),
            "Combined Alex and Simon response",
        )
        self.assertEqual(events[-1], ("", AGENTS_BY_NAME["Simon"]))
        service.select_agent.assert_not_called()

    @patch(
        "app.services.ai_service.direct_airtable_fee_response",
        return_value="Simon direct",
    )
    @patch("app.services.ai_service.direct_airtable_course_response", return_value=None)
    async def test_pdf_fee_intent_is_not_preempted_by_direct_fee(self, _course, _fee):
        service = AIService()
        service.get_cached_response = lambda *args: None
        service.set_cached_response = lambda *args: None
        service.set_session_agent = lambda *args: None
        response, agent = await service._chat(
            "According to the uploaded PDF, what is the AI fee?",
            "pdf-session",
        )
        self.assertEqual(agent.name, "Ethan")
        self.assertNotEqual(response, "Simon direct")

    @patch("app.services.ai_service.direct_airtable_fee_response", return_value=None)
    @patch(
        "app.services.ai_service.direct_airtable_course_response",
        return_value="Alex direct",
    )
    async def test_pdf_course_intent_is_not_preempted_by_direct_course(self, _course, _fee):
        service = AIService()
        service.get_cached_response = lambda *args: None
        service.set_cached_response = lambda *args: None
        service.set_session_agent = lambda *args: None
        response, agent = await service._chat(
            "What courses are listed in the uploaded document?",
            "pdf-session",
        )
        self.assertEqual(agent.name, "Ethan")
        self.assertNotEqual(response, "Alex direct")

    @patch("app.services.ai_service.direct_airtable_course_response", return_value=None)
    @patch("app.services.ai_service.direct_airtable_fee_response", return_value=None)
    async def test_empty_simon_stream_has_a_safe_fallback(self, _fee, _course):
        class EmptySpecialist:
            async def arun(self, *args, **kwargs):
                if False:
                    yield None

        service = AIService()
        service.select_agent = lambda *args: AGENTS_BY_NAME["Simon"]
        service._get_specialist = AsyncMock(return_value=EmptySpecialist())
        service.get_cached_response = lambda *args: None
        service.set_cached_response = lambda *args: None
        service.set_session_agent = lambda *args: None
        events = [
            event
            async for event in service._stream(
                "Tell me about payment options",
                "test-session",
            )
        ]
        self.assertTrue("".join(chunk for chunk, _ in events[:-1]))
        self.assertEqual(events[-1], ("", AGENTS_BY_NAME["Simon"]))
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

        self.assertEqual("".join(chunk for chunk, _ in events[:-1]), "Cached response")
        self.assertEqual(events[-1], ("", alex))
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
        fee.return_value = WORD_CHUNK_RESPONSE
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

        chunks = [chunk for chunk, _ in events[:-1]]
        self.assertEqual("".join(chunks), WORD_CHUNK_RESPONSE)
        self.assertTrue(
            all(len(chunk.split()) <= STREAM_WORDS_PER_CHUNK for chunk in chunks)
        )
        self.assertEqual(events[-1], ("", AGENTS_BY_NAME["Simon"]))
        service.set_cached_response.assert_called_once_with(
            "What is the fee?",
            "test-session",
            "abc",
            WORD_CHUNK_RESPONSE,
            AGENTS_BY_NAME["Simon"],
            "local",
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
            [("first second third ", None), ("fourth", None), ("", alex)],
        )

    @patch(
        "app.services.ai_service.direct_airtable_fee_response",
        return_value=WORD_CHUNK_RESPONSE,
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

        chunks = [chunk for chunk, _ in events[:-1]]
        self.assertEqual("".join(chunks), WORD_CHUNK_RESPONSE)
        self.assertTrue(
            all(len(chunk.split()) <= STREAM_WORDS_PER_CHUNK for chunk in chunks)
        )
        self.assertEqual(events[-1], ("", AGENTS_BY_NAME["Simon"]))


class ResponseChunkTests(unittest.TestCase):
    def test_chunking_preserves_exact_response(self):
        response = "Line one.\n\nLine two with markdown content."
        chunks = list(iter_response_chunks(response))

        self.assertGreater(len(chunks), 1)
        self.assertEqual("".join(chunks), response)
        self.assertTrue(
            all(len(chunk.split()) <= STREAM_WORDS_PER_CHUNK for chunk in chunks)
        )

    def test_chunking_never_splits_a_long_word(self):
        long_word = "A" * 70
        response = "Prefix " + long_word + " suffix"
        chunks = list(iter_response_chunks(response))

        self.assertEqual("".join(chunks), response)
        self.assertTrue(any(long_word in chunk for chunk in chunks))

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
