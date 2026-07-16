"""
test_notion_contact.py

Standalone test for notion_contact_tool.py — confirms the MCP connection
and the submit_contact_request wrapper both work end to end.
"""

import asyncio
from mcp_notion import get_notion_mcp
from notion_contact_tool import submit_contact_request


async def main():
    print("Connecting to Notion MCP server...")
    try:
        async with get_notion_mcp() as notion_tools:
            print("Connected. Submitting test contact request...\n")

            result = await submit_contact_request(
                notion_tools,
                name="Test User",
                phone="9999999999",
                email="test@example.com",
                reason="Testing notion_contact_tool wrapper"
            )

            result_str = str(result)

            if '"object":"error"' in result_str or '"object": "error"' in result_str:
                print("FAILED. Notion returned an error:")
                print(result_str)
            elif '"object":"page"' in result_str or '"object": "page"' in result_str:
                print("SUCCESS. Page created:")
                print(result_str)
            else:
                print("UNKNOWN RESULT — inspect manually:")
                print(result_str)

    except Exception as e:
        print("Connection or call FAILED with exception.")
        print(f"Error: {e}")


if __name__ == "__main__":
    asyncio.run(main())