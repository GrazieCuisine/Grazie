# GRAZIE Cuisine — Ollama AI version

This ZIP keeps the existing GRAZIE Cuisine website and replaces the AI backend's paid OpenAI API calls with **Ollama**, which runs an AI model on your own computer. The default text chatbot does not require an API key or per-message AI credits. For an 8 GB RAM computer, it defaults to the smaller `llama3.2:1b` model for faster responses, shorter outputs, a smaller context window, and a 30-minute keep-alive. You still need computer resources, electricity, and internet for the initial model download.

## Start on Windows

1. Extract this ZIP completely.
2. Install Ollama: https://ollama.com/download
3. Open Command Prompt and run:
   ```bash
   ollama pull llama3.2:1b
   ```
   This downloads the fast default chat model. The first download needs internet and free disk space.
4. Double-click `START_AI_BACKEND.bat` and keep its window open. The launcher installs the Python dependencies and starts the local API.
5. In a second window, double-click `START_WEBSITE.bat`.
6. Visit `http://127.0.0.1:8080/account.html`, sign in using the project's demo admin account, and open `admin.html` to use the AI workspace.
7. Visit `http://127.0.0.1:8000/api/health`. Check that `provider` is `ollama` and `model_available` is `true`.

If needed, edit `.env` beside `ai_backend.py`. The included `.env.example` has safe local defaults. No API key is needed.

## What is powered by Ollama

- Chat responses for restaurant FAQs, menu questions, recommendations, ordering guidance and reservations.
- Simple retrieval of text in documents uploaded through the AI knowledge-base UI. Knowledge documents and chat history are stored in a local SQLite database.
- Optional image analysis through a separately configured vision-capable Ollama model (disabled by default to reduce RAM use).
- The existing voice controls use browser speech APIs, not a paid AI API.
- The admin dashboard includes local analytics for booking trends, customer reviews, seasonality, pricing and top-selling items, competitor tracking, marketing campaign performance, and customer behavior indicators. AI business analysis now requests a complete report across all ten sections and allows a larger response budget to reduce reports stopping mid-analysis.
- Competitor observations and marketing campaign results are entered manually in the Data tools tab; they are not scraped from the web or automatically imported from advertising platforms.
- Customer cancellation scores are transparent heuristic indicators, not calibrated probabilities. Repeat-customer and satisfaction indicators use available local order/rating records and are not a trained predictive model.
- Analytics read browser `localStorage` data (`dahiOrders` and `dahiReservations`); data is device/browser-specific and may be incomplete. Use a shared backend/database before relying on this for real business decisions.

The assistant is instructed not to claim it has completed orders, accepted payments, or confirmed reservations. Actual ordering/reservation operations must be implemented through secure backend functions.

## Image analysis (uploaded images)

The Images tab previews the selected file and can analyze it with a local vision-capable Ollama model. The default suggested model is `qwen2.5vl:3b`; it is a separate download and can consume a significant amount of RAM. On an 8 GB computer, use one model at a time if memory becomes tight. To install it:

```bash
ollama pull qwen2.5vl:3b
```

Make sure `.env` contains `OLLAMA_VISION_MODEL=qwen2.5vl:3b`, then restart `START_AI_BACKEND.bat`. Image analysis is local and does not use per-image API credits. If you leave the vision model uninstalled, image analysis will report a clear setup error instead of working silently.

## Image generation with ComfyUI (local, no per-image API credits)

ComfyUI is the image-generation program. Ollama continues to power the text chat and optional image analysis; it does not generate images itself. Local generation uses your computer's hardware and electricity, and the first model download requires disk space. No per-image API credits are used.

1. Install and start ComfyUI. Open its interface, usually at `http://127.0.0.1:8188`.
2. Download/install a compatible text-to-image model in ComfyUI, load a working text-to-image workflow, and test that it generates an image.
3. In ComfyUI, choose **File → Export Workflow (API)**. Export the API-format JSON, not the regular workflow JSON.
4. Rename the exported API JSON to exactly `comfyui_workflow_api.json` and put it in the same `Grazie AI` folder as `ai_backend.py`.
5. Copy `.env.example` to `.env` if you do not already have a `.env`. Set:
   ```dotenv
   IMAGE_GEN_ENABLED=true
   IMAGE_GEN_URL=http://127.0.0.1:8188
   COMFYUI_WORKFLOW_FILE=comfyui_workflow_api.json
   ```
6. Keep ComfyUI running. Restart `START_AI_BACKEND.bat`, open the GRAZIE admin AI workspace, select the Images section, enter a prompt, and click **Generate image**. When ComfyUI finishes, the generated image is displayed directly inside the GRAZIE website under **Generated image**, with a download link. It is also saved in `generated_images` and appears in the **Saved images** gallery. Keep both ComfyUI and `START_AI_BACKEND.bat` running while using generation.

The integration follows the `KSampler` positive-conditioning connection to locate the positive `CLIPTextEncode` prompt, so it no longer relies on JSON node order. The workflow must still include a `SaveImage` node and all required ComfyUI models/custom nodes. Visit `http://127.0.0.1:8000/api/image/health` to check whether ComfyUI is reachable and the workflow file exists. If generation fails after that check, inspect the ComfyUI console for missing model files or unsupported nodes.

Keep ComfyUI bound to localhost. Do not expose port 8188 directly to the public internet. If ComfyUI is not running or no workflow JSON is present, image generation will report a setup error. Chat and uploaded-image analysis remain separate features.

## Voice interaction

- Click **Start listening** and allow microphone access. Speech recognition transcribes what you say into the Chat assistant's message box. It does not automatically send the message; click the Chat tab and Send message when ready.
- Type in the **Voice** text box to hear that typed text spoken aloud. Press Enter to speak immediately, or pause typing briefly.
- The Voice tab does not read answers from the Chat assistant section. Browser speech features depend on browser and operating-system support and are not AI API services.

## Configuration

- `OLLAMA_URL`: local Ollama service, default `http://127.0.0.1:11434`
- `OLLAMA_CHAT_MODEL`: default `llama3.2:1b`
- `OLLAMA_VISION_MODEL`: `qwen2.5vl:3b` for uploaded-image analysis (install separately; can use substantial RAM)
- `IMAGE_GEN_ENABLED`: false by default; set `true` after ComfyUI and the API workflow are ready
- `IMAGE_GEN_URL`: ComfyUI local API URL, default `http://127.0.0.1:8188`
- `COMFYUI_WORKFLOW_FILE`: API-format workflow JSON filename, default `comfyui_workflow_api.json`
- `GRAZIE_AI_DB`: SQLite database file
- `GRAZIE_AI_CORS_ORIGINS`: allowed local website origins

## Important: public GitHub Pages deployment

GitHub Pages serves static HTML/CSS/JavaScript; it does not run this Python backend or the Ollama model. The included launcher is for local testing on your own Windows computer. If your public website is hosted on GitHub Pages, customers on other devices cannot reach `127.0.0.1` on your computer.

For customers to use the chatbot online, deploy the Python API on a server that stays online, or set up a secured authenticated tunnel/reverse proxy to your computer. **Do not expose Ollama's port 11434 directly to the public internet.** Use HTTPS, backend authentication, rate limits, and request size/time limits. If your computer sleeps, shuts down, or loses internet, a locally hosted chatbot will be unavailable.

The website's current demo accounts/orders/reservations are stored in browser localStorage. They are not a shared database and are not automatically accessible to a remote backend. A production restaurant system should use server-side authentication and a shared database.

## Security / production limitations

This project remains a prototype. The demo staff/admin session check is browser-side only, and the current local backend has no real staff authentication. Do not expose it publicly without adding server-side authorization, secure sessions, HTTPS, rate limiting, monitoring, and appropriate data protection. Do not collect passwords or payment card details through the chatbot.

## Troubleshooting

See `AI_TROUBLESHOOTING.txt`. Most common fixes:
- Install and start Ollama.
- Run `ollama pull llama3.2:1b`.
- Confirm `.env` model name matches the installed model.
- Keep both `START_AI_BACKEND.bat` and `START_WEBSITE.bat` running.
- Test the API health page at `http://127.0.0.1:8000/api/health`.


## Speed settings for 8 GB RAM

- Default model: `llama3.2:1b` (faster, lower resource use; a 3B model may answer better but run slower).
- The backend preloads the chat model when possible and keeps it loaded for 30 minutes after requests.
- Responses are capped at 128 generated tokens by default, with a 2048-token context window and only the 4 most recent chat-memory entries.
- For a quality/speed tradeoff, install `llama3.2:3b` and set `OLLAMA_CHAT_MODEL=llama3.2:3b` in `.env`.
\n\n## General-purpose assistant behavior\n\nThe Chat assistant is configured to answer general questions, not only restaurant-related questions. It can help with writing, explanations, study, coding, planning, translation, summarization, and other text-based tasks. It does not automatically have live internet access, guaranteed factual accuracy, or the ability to perform real-world transactions. The default `llama3.2:1b` is lightweight but limited; for better responses, install a larger model such as `llama3.2:3b` and set `OLLAMA_CHAT_MODEL=llama3.2:3b` in `.env` (performance depends on your computer).\n

## Chat assistant website knowledge (updated)

The chat endpoint now reads the bundled HTML pages and relevant JavaScript/CSS references automatically each time a question is asked. It retrieves matching sections from the website and uploaded knowledge documents, then passes those excerpts plus the browser's supplied order/reservation summary to Ollama. This helps the assistant answer questions about features actually present in this ZIP instead of relying only on general model knowledge.

The assistant still cannot see another visitor's browser storage or a shared production database unless that data is securely sent to the backend. If the website is changed, restart the backend for a clean reload (the source is read on each chat request).


## Faster local image generation

The included ComfyUI API workflow is set to **512 × 512** for faster generation on lower-memory computers. This uses fewer pixels than 1024 × 1024 while keeping the existing Z Image Turbo workflow and its 8 sampling steps. Generation speed still depends on your CPU/GPU, available RAM/VRAM, and model loading time. Keep ComfyUI running between generations so it does not need to be restarted each time.

For larger images, change the width and height in `comfyui_workflow_api.json` back to 1024, but expect longer generation times.
