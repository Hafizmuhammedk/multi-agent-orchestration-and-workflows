from orchestrator import create_team


class AIService:

    def __init__(self):
        self.team = None

    async def initialize(self):
        if self.team is None:
            self.team = await create_team()

    async def chat(self, message: str):

        await self.initialize()

        response = await self.team.arun(message)

        if hasattr(response, "content"):
            return response.content

        return str(response)


ai_service = AIService()