import "./components/chat/ChatInterface.js";
import "./components/ui/Toast.js";
import "./styles/global.css";

// Initialize the chat interface when DOM is ready
document.addEventListener("DOMContentLoaded", () => {
  const chat = document.createElement("diamyn-chat-interface");
  document.body.appendChild(chat);
});
