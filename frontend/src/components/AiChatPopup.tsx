import { useState } from "react";
import type { KeyboardEvent } from "react";
import "./AiChatPopup.css";

interface Props {
  onSend: (text: string) => void;
  onClose: () => void;
  busy?: boolean;
}

/** 弹出式 AI 对话：一句话描述修图意图，回车或点发送。 */
export default function AiChatPopup({ onSend, onClose, busy }: Props) {
  const [text, setText] = useState("");
  const send = () => {
    const value = text.trim();
    if (!value || busy) return;
    onSend(value);
    setText("");
  };
  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); }
  };
  return (
    <div className="ai-popup" data-testid="ai-popup">
      <div className="ai-popup-head">
        <strong>AI 助手</strong>
        <button data-testid="ai-popup-close" aria-label="关闭" onClick={onClose}>×</button>
      </div>
      <p className="ai-popup-hint" data-testid="ai-popup-hint">
        用一句话说明要怎么改，例如「水平翻转」或「去背景再调亮点」。多步计划会先列出再执行。
      </p>
      <div className="ai-popup-log" data-testid="ai-popup-log" />
      <div className="ai-popup-compose">
        <textarea data-testid="ai-popup-input" aria-label="AI 修图描述"
                  placeholder="说明要怎么改，例如：去背景再水平翻转。回车发送"
                  value={text} onChange={(e) => setText(e.target.value)} onKeyDown={onKeyDown} />
        <button className="btn btn-primary" data-testid="ai-popup-send"
                disabled={!text.trim() || busy} onClick={send}>{busy ? "执行中…" : "发送"}</button>
      </div>
    </div>
  );
}
