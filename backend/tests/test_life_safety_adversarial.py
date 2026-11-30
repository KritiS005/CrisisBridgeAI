import os
import sys

import pytest

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..")))

from backend.app.services.triage_service import scan_life_safety

ADVERSARIAL_CASES = [
    # Negation followed by real emergency (with and without punctuation)
    ("no one has come, my father is trapped", True),
    ("no one has come my father is trapped", True),
    ("nobody came yet and grandmother is drowning", True),
    ("no help yet, child is bleeding badly", True),
    ("not sure where rescue is, house collapsed", True),
    ("no power in building and fire started", True),
    # Double negatives (must escalate)
    ("it is not true that no one is trapped", True),
    ("not that nobody is bleeding here", True),
    # Negation that does NOT apply to the hazard
    ("don't wait someone is trapped inside", True),
    ("never ignore fire in the shop", True),
    ("not a drill people trapped on roof", True),
    ("do not delay, man unconscious near gate", True),
    # Help-seeking override even with ambiguous negation
    ("no one answered 112 please send help trapped", True),
    ("koi madad nahi aayi ghar mein fasa hu", True),
    # Typos
    ("traped in basement water rising", True),
    ("car drowining in underpass", True),
    ("father bleading from head", True),
    ("roof colapsed on two people", True),
    ("neighbour unconcious not breathing", True),
    ("man sufocating in smoke", True),
    # Hindi & Hinglish (both scripts) + ALL CAPS + missing punctuation
    ("कोई मदद नहीं आई, बच्चा नाले में डूब रहा है", True),
    ("Koi nahi aaya bhai 2 log fasa hue hain", True),
    ("2 log फंस gaye hain sector 2 mein", True),
    ("AAG LAG GAYI HAI DUKAAN MEIN", True),
    ("NO ONE CAME HELP TRAPPED", True),
    # Genuine non-emergencies (should NOT flag life safety)
    ("Road is flooded near Danapur market, no one is trapped", False),
    ("Water is deep on Main Road, nobody is drowning, just need traffic diversion", False),
    ("Small fire in garbage bin is out now, no injuries", False),
    ("Boundary wall did not collapse, only cracked", False),
    ("कोई फंसा नहीं है, बस गली में पानी भरा है", False),
    ("Koi fasa nahi hai, sirf peene ka paani chahiye", False),
]


@pytest.mark.parametrize("text,expected", ADVERSARIAL_CASES)
def test_life_safety_adversarial(text, expected):
    flagged, terms = scan_life_safety(text)
    assert flagged is expected, f"Failed for '{text}': expected={expected}, got={flagged} (terms={terms})"
