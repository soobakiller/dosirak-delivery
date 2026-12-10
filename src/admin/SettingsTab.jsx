import { useState } from "react";
import { db } from "../firebase";
import { doc, setDoc, deleteDoc } from "firebase/firestore";
import {
  DEFAULT_VOLUNTEER_GUIDE,
  buildingLabel,
  getActiveRooms,
  getMealCounts,
  removeFromList,
} from "../shared";

function DraftText({ title, hint, value, onSave, rows = 4, extra }) {
  const [draft, setDraft] = useState(null);
  const [status, setStatus] = useState("");
  const current = draft ?? value;
  const dirty = draft !== null && draft !== value;

  async function save() {
    if (!dirty) return;
    setStatus("저장 중...");
    try {
      await onSave(draft);
      setDraft(null);
      setStatus("✓ 저장됨");
    } catch (error) {
      console.error(error);
      setStatus("⚠ 저장 실패");
    }
  }

  return (
    <section className="a-card">
      <div className="a-card-title">{title}</div>
      {hint && <p className="a-hint" style={{ marginBottom: 8 }}>{hint}</p>}
      <textarea
        className="a-textarea"
        rows={rows}
        value={current}
        onChange={(e) => {
          setDraft(e.target.value);
          setStatus("");
        }}
      />
      <div className="a-row-end">
        {extra?.(setDraft)}
        <span className="a-hint">{dirty ? "저장 안 됨" : status}</span>
        <button type="button" className="a-btn primary" disabled={!dirty} onClick={save}>
          저장
        </button>
      </div>
    </section>
  );
}

export default function SettingsTab({ settings, buildingDocs, showToast }) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [openHidden, setOpenHidden] = useState(null);

  async function changePassword() {
    if (currentPassword !== settings.password) {
      alert("현재 비밀번호가 틀렸습니다.");
      return;
    }
    if (!newPassword.trim()) {
      alert("새 비밀번호를 입력하세요.");
      return;
    }
    await setDoc(doc(db, "settings", "admin"), { password: newPassword });
    setCurrentPassword("");
    setNewPassword("");
    showToast("비밀번호를 바꿨습니다.");
  }

  async function restore(id) {
    await removeFromList("buildingHidden", "hidden", id);
    showToast(`${buildingLabel(id)}을(를) 다시 보이게 했습니다.`);
  }

  async function remove(id) {
    if (!window.confirm(`${buildingLabel(id)}을(를) 완전히 삭제할까요?\n호수 정보까지 모두 지워지고 복구할 수 없습니다.`)) {
      return;
    }
    await deleteDoc(doc(db, "buildings", id));
    await removeFromList("buildings", "list", id);
    await removeFromList("buildingHidden", "hidden", id);
    showToast(`${buildingLabel(id)}을(를) 삭제했습니다.`);
  }

  return (
    <div>
      <DraftText
        title="📢 전체 공지"
        hint="봉사자 첫 화면에 보입니다. 비워 두면 공지 칸이 사라집니다."
        value={settings.notice}
        onSave={(value) => setDoc(doc(db, "notice", "all"), { message: value })}
      />

      <DraftText
        title="📖 사용 안내"
        hint="'기본 사용 방법', '버튼 안내' 줄은 굵게 표시됩니다."
        value={settings.guide ?? DEFAULT_VOLUNTEER_GUIDE}
        rows={12}
        onSave={(value) =>
          setDoc(doc(db, "settings", "volunteerGuide"), { content: value })
        }
        extra={(setDraft) => (
          <button
            type="button"
            className="a-btn small"
            onClick={() => setDraft(DEFAULT_VOLUNTEER_GUIDE)}
          >
            새 화면용 기본 안내 불러오기
          </button>
        )}
      />

      <section className="a-card">
        <div className="a-card-title">👁 숨긴 동</div>
        {settings.hidden.length === 0 && (
          <p className="a-muted">숨긴 동이 없습니다.</p>
        )}
        {settings.hidden.map((id) => {
          const data = buildingDocs[id];
          const meals = getMealCounts(data?.rooms);
          const isOpen = openHidden === id;
          return (
            <div key={id} className="a-hidden-row">
              <div className="a-hidden-top">
                <b>{buildingLabel(id)}</b>
                <div className="a-hidden-actions">
                  <button type="button" className="a-btn small" onClick={() => setOpenHidden(isOpen ? null : id)}>
                    {isOpen ? "닫기" : "자세히"}
                  </button>
                  <button type="button" className="a-btn small primary" onClick={() => restore(id)}>
                    복구
                  </button>
                  <button type="button" className="a-btn small danger" onClick={() => remove(id)}>
                    삭제
                  </button>
                </div>
              </div>
              {isOpen && (
                <div className="a-hint" style={{ marginTop: 6 }}>
                  🍱 {meals.lunch} · 🥣 {meals.soup} · 🌱 {meals.lohas} · 🏠{" "}
                  {getActiveRooms(data?.rooms).length}집
                  <br />
                  {(data?.rooms || []).map((r) => r.room).join(", ") || "호수 없음"}
                </div>
              )}
            </div>
          );
        })}
      </section>

      <section className="a-card">
        <div className="a-card-title">🔑 비밀번호 변경</div>
        <input
          type="password"
          className="a-input"
          placeholder="현재 비밀번호"
          value={currentPassword}
          onChange={(e) => setCurrentPassword(e.target.value)}
          style={{ marginBottom: 8 }}
        />
        <input
          type="password"
          className="a-input"
          placeholder="새 비밀번호"
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
        />
        <div className="a-row-end">
          <button type="button" className="a-btn primary" onClick={changePassword}>
            비밀번호 변경
          </button>
        </div>
      </section>
    </div>
  );
}
