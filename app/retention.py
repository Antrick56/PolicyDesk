"""A person's data: export it, erase it, and delete old text on a schedule."""

from app import repo
from app.db import Database
from app.domain import User

ERASED = "[erased]"


def export_user_data(db: Database, user: User) -> dict[str, object]:
    """Return all data PolicyDesk stores for `user` without credentials."""
    with db.session() as conn:
        questions = [
            dict(row)
            for row in conn.execute(
                "SELECT question_masked, status, created_at "
                "FROM interactions WHERE tenant_id = ? AND user_id = ?",
                (user.tenant_id, user.id),
            )
        ]
        feedback = [
            dict(row)
            for row in conn.execute(
                "SELECT f.interaction_id, f.rating "
                "FROM feedback f "
                "JOIN interactions i ON i.id = f.interaction_id "
                "WHERE i.tenant_id = ? AND f.user_id = ?",
                (user.tenant_id, user.id),
            )
        ]
        tickets = [
            dict(row)
            for row in conn.execute(
                "SELECT id, title, body, status "
                "FROM tickets WHERE tenant_id = ? AND user_id = ?",
                (user.tenant_id, user.id),
            )
        ]
    return {
        "profile": {
            "email": user.email,
            "role": user.role,
            "departments": sorted(user.departments),
        },
        "questions": questions,
        "feedback": feedback,
        "tickets": tickets,
    }


def erase_user_data(db: Database, user: User, now: float) -> dict[str, int]:
    """Erase the user's text while retaining token counts and an audit event."""
    with db.session(write=True) as conn:
        feedback = conn.execute(
            "DELETE FROM feedback WHERE user_id = ? "
            "AND interaction_id IN (SELECT id FROM interactions WHERE tenant_id = ?)",
            (user.id, user.tenant_id),
        ).rowcount
        questions = conn.execute(
            "UPDATE interactions SET question_masked = ?, user_id = ? "
            "WHERE tenant_id = ? AND user_id = ?",
            (ERASED, ERASED, user.tenant_id, user.id),
        ).rowcount
        tickets = conn.execute(
            "UPDATE tickets SET title = ?, body = ? WHERE tenant_id = ? AND user_id = ?",
            (ERASED, ERASED, user.tenant_id, user.id),
        ).rowcount
        conn.execute(
            "DELETE FROM pending_actions WHERE tenant_id = ? AND user_id = ?",
            (user.tenant_id, user.id),
        )
        # Keep only actor/action identifiers in the audit chain, never erased text.
        repo.add_audit(conn, user.tenant_id, user.id, "data_erased", "", now)
    return {"questions": questions, "feedback": feedback, "tickets": tickets}


def purge_old_text(db: Database, keep_days: int, now: float) -> int:
    """Replace masked question text older than `keep_days` with `ERASED`."""
    if keep_days < 0:
        raise ValueError("keep_days must be non-negative")
    cutoff = now - keep_days * 86_400
    with db.session(write=True) as conn:
        return conn.execute(
            "UPDATE interactions SET question_masked = ? "
            "WHERE created_at < ? AND question_masked != ?",
            (ERASED, cutoff, ERASED),
        ).rowcount
