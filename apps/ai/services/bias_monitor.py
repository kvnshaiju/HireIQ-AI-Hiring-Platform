from collections import defaultdict
from typing import Any


def compute_pass_rate(applications: list[dict], group_key: str) -> dict[str, float]:
    """Compute pass rates grouped by a given key."""
    groups: dict[str, dict[str, int]] = defaultdict(lambda: {"total": 0, "passed": 0})

    PASSED_STATUSES = {"SCREENED", "SHORTLISTED", "INTERVIEWING", "OFFER", "HIRED"}

    for app in applications:
        group_value = app.get(group_key) or "unknown"
        groups[group_value]["total"] += 1
        if app.get("status") in PASSED_STATUSES:
            groups[group_value]["passed"] += 1

    pass_rates = {}
    for group, counts in groups.items():
        if counts["total"] > 0:
            pass_rates[group] = round(counts["passed"] / counts["total"], 4)
        else:
            pass_rates[group] = 0.0

    return pass_rates


def apply_four_fifths_rule(pass_rates: dict[str, float]) -> list[dict]:
    """
    Apply EEOC 4/5ths rule:
    Flag groups with pass rate < 80% of the highest group's pass rate.
    """
    if not pass_rates:
        return []

    highest_rate = max(pass_rates.values())
    threshold = highest_rate * 0.8  # 4/5ths rule

    flags = []
    for group, rate in pass_rates.items():
        if rate < threshold and highest_rate > 0:
            disparity_ratio = rate / highest_rate if highest_rate > 0 else 0
            flags.append({
                "group": group,
                "pass_rate": rate,
                "highest_pass_rate": highest_rate,
                "disparity_ratio": round(disparity_ratio, 4),
                "rule": "4/5ths (EEOC)",
                "severity": "high" if disparity_ratio < 0.6 else "medium",
            })

    return flags


async def monitor_selection_fairness(
    job_id: str,
    applications: list[dict],
) -> dict:
    """
    Compute pass rates by application source.
    Apply 4/5ths rule and flag disparities.
    """
    if not applications:
        return {
            "job_id": job_id,
            "total_applications": 0,
            "source_pass_rates": {},
            "disparity_flags": [],
            "requires_review": False,
            "summary": "No applications to analyze",
        }

    source_pass_rates = compute_pass_rate(applications, "source")
    disparity_flags = apply_four_fifths_rule(source_pass_rates)

    # Overall stats
    total = len(applications)
    passed_statuses = {"SCREENED", "SHORTLISTED", "INTERVIEWING", "OFFER", "HIRED"}
    passed = sum(1 for a in applications if a.get("status") in passed_statuses)
    overall_pass_rate = round(passed / total, 4) if total > 0 else 0.0

    # Average match scores by source
    source_avg_scores: dict[str, list[float]] = defaultdict(list)
    for app in applications:
        source = app.get("source") or "unknown"
        score = app.get("matchScore")
        if score is not None:
            source_avg_scores[source].append(float(score))

    source_score_averages = {
        source: round(sum(scores) / len(scores), 4)
        for source, scores in source_avg_scores.items()
        if scores
    }

    requires_review = len(disparity_flags) > 0

    return {
        "job_id": job_id,
        "total_applications": total,
        "overall_pass_rate": overall_pass_rate,
        "source_pass_rates": source_pass_rates,
        "source_avg_scores": source_score_averages,
        "disparity_flags": disparity_flags,
        "requires_review": requires_review,
        "summary": (
            f"Analyzed {total} applications. "
            f"Overall pass rate: {overall_pass_rate:.1%}. "
            + (
                f"⚠️ {len(disparity_flags)} disparity flag(s) detected requiring review."
                if requires_review
                else "No significant disparities detected."
            )
        ),
    }
