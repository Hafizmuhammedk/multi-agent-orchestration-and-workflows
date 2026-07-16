import asyncio

import streamlit as st

from orchestrator import create_team


st.set_page_config(
    page_title="Mentrex Academy AI",
    page_icon="🤖",
    layout="wide",
)

st.title("🤖 Mentrex Academy AI Assistant")

st.markdown(
    """
Welcome to **Mentrex Academy**.

Our AI assistant can help you with:

- 📚 Course Guidance
- 💰 Fees & Payments
- 🤖 AI / Machine Learning Mentoring
- 🌐 Web Development Mentoring
"""
)

# ---------------------------------------------------------------------
# Session State
# ---------------------------------------------------------------------

if "messages" not in st.session_state:
    st.session_state.messages = []

if "team" not in st.session_state:
    with st.spinner("Initializing AI Team..."):
        st.session_state.team = asyncio.run(create_team())

# ---------------------------------------------------------------------
# Display Chat History
# ---------------------------------------------------------------------

for message in st.session_state.messages:
    with st.chat_message(message["role"]):
        st.markdown(message["content"])

# ---------------------------------------------------------------------
# Chat Input
# ---------------------------------------------------------------------

prompt = st.chat_input("Ask me anything...")

if prompt:

    st.session_state.messages.append(
        {
            "role": "user",
            "content": prompt,
        }
    )

    with st.chat_message("user"):
        st.markdown(prompt)

    with st.chat_message("assistant"):

        placeholder = st.empty()

        with st.spinner("Thinking..."):

            try:
                team = st.session_state.team

                # -----------------------------------------------------------------
                # IMPORTANT
                #
                # Replace arun() with the correct response method if your
                # Agno version uses a different API.
                # -----------------------------------------------------------------

                response = asyncio.run(team.arun(prompt))

                if hasattr(response, "content"):
                    answer = response.content
                else:
                    answer = str(response)

            except Exception as e:
                answer = f"❌ Error:\n\n{e}"

        placeholder.markdown(answer)

    st.session_state.messages.append(
        {
            "role": "assistant",
            "content": answer,
        }
    )