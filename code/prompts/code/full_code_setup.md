I would like to create a ReactJS frontend + Python FastAPI backend + Python FastMCP MCP server based application.

Create vite based ReactJS app with JSX not TypeScript.

Use:
fastapi 0.136.0
fastmcp 3.2.4

rsuite 6.1.2 for the frontend UI components.
Use AGGrid 35.2.1 for tables.

In the frontend I need the following page:
1. Dashboard: Which lists the different apps available as cards. Each card should have the app name, a brief description, and a button to access the app. The dashboard should also have a search bar to filter the apps by name or description.
2. App 1: Name is "AI Assistant". This app provides users with an AI-powered assistant that can help with various tasks such as scheduling, reminders, and answering questions. The app should have a clean and intuitive interface, with a chat-like design for interacting with the assistant.
2.1. Pages:
2.1.1. Chat Page: This page allows users to interact with the AI assistant through a chat interface. Users can type their queries or commands, and the assistant will respond accordingly. We should have the ability to choose the model to use for the assistant with other setting shown in modal. The other settings like system prompt, temperature, and MCP server and tools available should be easily accessible from the chat page, allowing users to customize their experience with the assistant. Right now we can have a button to open the settings modal, and in the modal we can have the options to choose the model, set the system prompt, adjust the temperature, and configure the MCP server and tools. This way, users can easily access and modify these settings without leaving the chat page. Create appropriate APIs needed in the backend to support these functionalities, such as fetching available models, saving user settings, and handling chat interactions with the AI assistant. Create necessary tables in the database to store user settings, chat history, and any other relevant information. Ensure that the frontend communicates effectively with the backend APIs to provide a seamless user experience when interacting with the AI assistant. The chat answer should be streamed to the user as it is generated, providing a real-time response experience. Implement the necessary backend logic to support streaming responses from the AI assistant, and ensure that the frontend can handle and display these streamed responses appropriately in the chat interface.

Use LiteLLM for the AI assistant, which allows for efficient and scalable language model interactions. Integrate LiteLLM into the backend to handle the processing of user queries and generation of responses. Ensure that the frontend can communicate with the backend to send user queries and receive responses from the LiteLLM-powered AI assistant in real-time. Use litellm 1.83.9 version.

Use "http://127.0.0.1:1234/v1" as OpenAI base URL and token as 123, put them in a .env and use dotenv to load them in the backend. Ensure that the backend can authenticate with the OpenAI API using the provided token and base URL, and that it can send requests to the API to process user queries and generate responses from the AI assistant.

Use the model "openai/google/gemma-4-e4b" for the AI assistant. Ensure that the backend is configured to use this specific model when processing user queries and generating responses. The frontend should also reflect this choice of model in the settings modal, allowing users to see which model is currently being used for the AI assistant. Make this model selection configurable in the backend in a config.py file, so that it can be easily changed in the future if needed.

In the backend create routes folder for handling routes and service folder for handling the business logic of the AI assistant. This will help in organizing the code and separating concerns, making it easier to maintain and extend the functionality of the AI assistant in the future.

Use a utils folder in the backend for any utility functions that may be needed across different parts of the application, such as formatting responses, handling errors, or managing database interactions. This will help in keeping the codebase clean and organized, and allow for easier reuse of common functionality throughout the backend.

Use logger in the backend to log important events and errors that occur during the operation of the AI assistant. This will help in monitoring the performance of the assistant, identifying any issues that arise, and providing insights into user interactions with the assistant. Ensure that the logging is set up to capture relevant information while maintaining user privacy and security.

Use the following PostgreSQL database configuration in the backend:
DB_USERNAME="postgres"
DB_PASSWORD="AshokKrishna333"
DB_HOST_NAME="localhost"
DB_DATABASE_NAME="postgres"

Provide buttons to create new chat, view chat history, and access settings on the chat page. The "New Chat" button will allow users to start a new conversation with the AI assistant, while the "Chat History" button will take them to the Chat History Page where they can view past interactions. The "Settings" button will open the settings modal where users can customize their experience with the AI assistant.

Provide ways to resume past conversations with the AI assistant. Users should be able to select a past conversation from the chat history and continue the interaction from where they left off. This will allow users to maintain continuity in their interactions with the AI assistant and easily pick up on previous discussions.

Store the token usage and other relevant information in the database to keep track of user interactions and preferences. This will help in providing a personalized experience for users and allow for better management of resources when interacting with the AI assistant.

In the settings the user can add a new MCP server with its URL and token, and select which tools are available for the assistant to use. This will allow users to customize their experience with the AI assistant and enable it to access additional functionalities through the MCP server.

In the backend we need to load the selected MCP tools from the MCP server and make them available for the AI assistant to use. This will involve fetching the list of available tools from the MCP server and integrating them into the backend logic for processing user queries and generating responses from the AI assistant.

Basically this chat page is going to be a single agent interface where the user can interact with the AI assistant, and the assistant can utilize various tools and functionalities through the MCP server to provide more comprehensive and useful responses to the user's queries and commands.

The response from the server will be a:
- A simple MD text response, which will be displayed in the chat interface as a regular message from the AI assistant. Use "markdown-to-jsx 9.7.16" in the frontend.
- A JSON object in the following format:
{
    "type": "response | response_stream",
    "message": {
        "components": [
            {
                "type": "text",
                "content": "This is a text response from the AI assistant."
            },
            {
                "type": "image",
                "content": "https://example.com/image.jpg"
            },
            {
                "type": "markdown",
                "content": "This is a **markdown** response from the AI assistant."
            },
            {
                "type": "html",
                "css": "custom-style",
                "html": "<div>This is an HTML response from the AI assistant.</div>"
            },
            {
                "type": "loader",
                "content": "Loading..." // The content to display in the chat interface while the response is being generated
            },
            {
                "type": "loader",
                "content": {
                    "status": "loading | success | error",
                    "message": {
                        "type": "text | markdown | html",
                        "content": "This is a loader message from the AI assistant.", // The content of the message to display when the loader is clicked
                        "display_text": "Loading..." // Optional text to display in the chat interface
                    }
                }
            },
            {
                "type": "apex-chart",
                "content": {
                    "config": {
                        "chart": { // ApexCharts configuration options
                            "type": "bar"
                        },
                        "series": [
                            {
                                "name": "Example Series",
                                "data": [10, 20, 30, 40]
                            }
                        ],
                        "xaxis": {
                            "categories": ["Category 1", "Category 2", "Category 3", "Category 4"]
                        }
                    },
                    "data": { // The data to be used in the chart
                        "labels": ["Category 1", "Category 2", "Category 3", "Category 4"],
                        "series": [
                            {
                                "name": "Example Series",
                                "data": [10, 20, 30, 40]
                            }
                        ]
                    }
                }
            },
            {
                "type": "table",
                "content": {
                    "headers": ["Column 1", "Column 2", "Column 3"],
                    "rows": [
                        ["Row 1 Column 1", "Row 1 Column 2", "Row 1 Column 3"],
                        ["Row 2 Column 1", "Row 2 Column 2", "Row 2 Column 3"],
                        ["Row 3 Column 1", "Row 3 Column 2", "Row 3 Column 3"]
                    ]
                }
            }
        ]
    }
}

- The communication between the frontend and backend will be happening over a WebSocket connection to allow for real-time streaming of responses from the AI assistant. The frontend will be designed to handle and display both simple MD text responses and structured JSON responses appropriately in the chat interface, providing a rich and interactive experience for users when interacting with the AI assistant.
- Loader can be clicked to show the message content when the status is success or error in a modal. Use appropriate color coding for the loader status, such as blue for loading, green for success, and red for error. Ensure that the frontend can handle and display these different types of responses appropriately in the chat interface, providing a rich and interactive experience for users when interacting with the AI assistant.
- Create a custom component named JSONToComponent that takes the JSON response from the server and renders the appropriate components in the chat interface based on the type of content specified in the JSON. This component will be responsible for parsing the JSON response and rendering text, images, markdown, HTML, loaders, charts, and tables as needed to provide a dynamic and engaging user experience when interacting with the AI assistant.
- When the LLM streams JSON from the backend use the package jsonrepair 3.14.0 to handle any incomplete JSON data and ensure that the frontend can properly parse and render the streamed responses from the AI assistant in real-time.
- Use appropriate prompting in the backend to ensure that the AI assistant generates responses in the expected JSON format, allowing for a consistent and structured response format that can be easily handled by the frontend.
- Use the AGGrid component to display tabular data in the chat interface when the AI assistant returns a response with a table type. Ensure that the AGGrid component is properly configured to display the headers and rows of the table as specified in the JSON response from the server, providing an interactive and user-friendly way for users to view and interact with tabular data returned by the AI assistant.
- Provide nice styling and formatting for the chat interface to enhance the user experience when interacting with the AI assistant. Use appropriate colors, fonts, and layout to create an intuitive and visually appealing chat interface that encourages users to engage with the AI assistant and makes it easy for them to read and understand the responses generated by the assistant.
- Use loaders and visual indicators to provide feedback to users when the AI assistant is processing their queries and generating responses. This will help manage user expectations and provide a smoother experience when interacting with the assistant, especially when responses may take some time to generate.
- Note: The AI can stream both simple MD text responses and structured JSON responses. The frontend should be designed to handle and display both types of responses appropriately in the chat interface, providing a rich and interactive experience for users when interacting with the AI assistant.
- Prompt the AI to use the structured JSON format for responses when the response requires rich content such as images, markdown, HTML, charts, or tables. For simpler text responses, the AI can return a plain MD text response. This will allow for a more dynamic and engaging user experience when interacting with the AI assistant, while still providing simple and straightforward responses when appropriate.

2.1.2. Chat History Page: This page displays the history of interactions with the AI assistant. Users can view past conversations and search through them for specific information. Have a list page with the history of interactions, and a search bar to filter the conversations by keywords or dates. Show this as a table. An action column with buttons to view the full conversation or delete it.

---

Backend:
- Create necessary API endpoints to support the functionalities of the chat page, such as fetching available models, saving user settings, handling chat interactions, and managing chat history. Ensure that these endpoints are properly secured and authenticated to protect user data and maintain the integrity of the application.
- Implement the business logic for processing user queries, generating responses from the AI assistant, and managing user settings and chat history. This will involve integrating with the LiteLLM library for language model interactions, as well as handling database operations for storing user data and chat history.
- Ensure that the backend can handle streaming responses from the AI assistant and send them to the frontend in real-time, allowing for a responsive and interactive user experience when interacting with the chat page.
- Implement error handling and logging in the backend to capture any issues that arise during the operation of the AI assistant, and provide insights into user interactions and system performance. This will help in maintaining the reliability and stability of the application, as well as providing valuable information for future improvements and debugging.
- Use middleware in the backend to handle common tasks such as authentication, logging, and error handling across all API endpoints. This will help in keeping the codebase clean and organized, and ensure that these important functionalities are consistently applied throughout the application.
- Ensure that the backend is properly configured to connect to the PostgreSQL database using the provided configuration, and that it can perform necessary database operations for storing user settings, chat history, and other relevant information. This will involve setting up database models, creating tables, and implementing database queries as needed to support the functionalities of the chat page and AI assistant.

Sample Folder Structure:
- backend/
  - app/
    - main.py
    - config.py
    - routes/
      - __init__.py
      - chat.py
      - settings.py
      - history.py
    - services/
      - __init__.py
      - chat_service.py
      - settings_service.py
      - history_service.py
    - utils/
      - __init__.py
      - database.py
      - logger.py

MCP Server:
- Set up a FastMCP MCP server to handle interactions with the AI assistant and provide additional functionalities through tools available on the MCP server. This will involve configuring the MCP server, defining available tools, and integrating it with the backend to allow the AI assistant to utilize these tools when processing user queries and generating responses.
- Seed it with a single tool calculator which does calculation based on python eval and returns the result. This will provide a simple example of how the AI assistant can utilize tools from the MCP server to enhance its capabilities and provide more comprehensive responses to user queries.
- Use the FastAPI message passing to pass communication to the server saying started the tool, working on it, and completed the tool execution with the result. This will allow for real-time updates in the chat interface when the AI assistant is utilizing tools from the MCP server, providing a more interactive and engaging user experience when interacting with the assistant. Use the loader component to show the status of the tool execution in the chat interface, providing visual feedback to users when the assistant is working on a task using a tool from the MCP server. The server will send updates on the status of the tool execution, and the frontend will update the loader component accordingly to reflect the current status, such as loading, success, or error. This will help manage user expectations and provide a smoother experience when the AI assistant is utilizing tools from the MCP server to process user queries and generate responses.
