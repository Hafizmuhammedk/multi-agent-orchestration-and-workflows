import os
from dotenv import load_dotenv

from livekit import agents
from livekit.agents import Agent, AgentServer, AgentSession, room_io
from livekit.plugins import deepgram, groq, noise_cancellation, silero


load_dotenv()

# Raise this value to ignore more background noise, or lower it to detect
# quieter speech. Silero's default is 0.5.
VOICE_ACTIVATION_THRESHOLD = 0.60


class Assistant(Agent):
    def __init__(self) -> None:
        super().__init__(
            instructions="""
            Your name is Thameem.
            You are a helpful voice assistant.
            Keep your responses clear, short, and natural.
            Answer in English unless the user requests another language.
            """)


server = AgentServer()


@server.rtc_session(agent_name="my-agent")
async def voice_agent(ctx: agents.JobContext):
    session = AgentSession(
        # User voice to text
        stt=deepgram.STT(
            model="nova-3",
            language="en",
        ),

        # AI brain
        llm=groq.LLM(
            model="openai/gpt-oss-120b",
        ),

        # AI text to voice
        tts=deepgram.TTS(
            # model="aura-2-theia-en",

            model="aura-2-odysseus-en",
        ),

        # Detect when user starts and stops speaking
        vad=silero.VAD.load(
            activation_threshold=VOICE_ACTIVATION_THRESHOLD,
        ),
    )

    await session.start(
        room=ctx.room,
        agent=Assistant(),
        room_options=room_io.RoomOptions(
            audio_input=room_io.AudioInputOptions(
                noise_cancellation=noise_cancellation.BVC(),
            ),
        ),
    )

    await session.generate_reply(
        instructions="Greet user briefly and ask how you can help."
    )


if __name__ == "__main__":
    agents.cli.run_app(server)
