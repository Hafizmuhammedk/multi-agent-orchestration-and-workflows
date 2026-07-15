TARGET_PAGE_ID = "39ec0f34-0ac1-8044-a2a8-c65e76015c5b"


async def submit_contact_request(notion_tools, name: str, phone: str, email: str, reason: str):
    funcs = getattr(notion_tools, "functions", None)
    if not funcs or "API-post-page" not in funcs:
        raise RuntimeError("API-post-page tool not available on this MCP connection")

    tool_func = funcs["API-post-page"]

    args = {
        "parent": {"page_id": TARGET_PAGE_ID},
        "properties": {
            "title": {"title": [{"text": {"content": f"Contact Request — {name}"}}]}
        },
        "children": [
            {"object": "block", "type": "paragraph",
             "paragraph": {"rich_text": [{"text": {"content": f"Name: {name}"}}]}},
            {"object": "block", "type": "paragraph",
             "paragraph": {"rich_text": [{"text": {"content": f"Phone: {phone}"}}]}},
            {"object": "block", "type": "paragraph",
             "paragraph": {"rich_text": [{"text": {"content": f"Email: {email}"}}]}},
            {"object": "block", "type": "paragraph",
             "paragraph": {"rich_text": [{"text": {"content": f"Reason: {reason}"}}]}},
        ],
    }

    result = await tool_func.entrypoint(**args)
    return result