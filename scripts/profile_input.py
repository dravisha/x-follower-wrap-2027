"""Accept an X username or an unambiguous profile link. Never open the link."""
import re


def profile_handle(value):
    raw = (value or "").strip()
    if re.fullmatch(r"@?[A-Za-z0-9_]{1,15}", raw):
        return raw.removeprefix("@")
    match = re.fullmatch(
        r"(?:(?:https?://)?(?:www\.|mobile\.)?(?:x|twitter)\.com/)"
        r"([A-Za-z0-9_]{1,15})/?(?:[?#][^\s]*)?", raw, re.I | re.ASCII)
    reserved = {"i", "intent", "share", "home", "explore", "search", "messages",
                "notifications", "settings", "compose", "login", "signup", "hashtag"}
    if not match or match[1].lower() in reserved:
        return None
    return match[1]
