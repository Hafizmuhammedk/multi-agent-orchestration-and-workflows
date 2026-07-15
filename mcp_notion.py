import os
import json
from contextlib import asynccontextmanager
from dotenv import load_dotenv
from agno.tools.mcp import MCPTools
from mcp import StdioServerParameters

load_dotenv()

NOTION_API_KEY = os.environ["NOTION_API_KEY"]


@asynccontextmanager
async def get_notion_mcp():
    server_params = StdioServerParameters(
        command="npx",
        args=["-y", "@notionhq/notion-mcp-server"],
        env={
            **os.environ,
            "OPENAPI_MCP_HEADERS": json.dumps({
                "Authorization": f"Bearer {NOTION_API_KEY}",
                "Notion-Version": "2022-06-28",
            }),
        },
    )

    async with MCPTools(server_params=server_params) as mcp_tools:
        yield mcp_tools