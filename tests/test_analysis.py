"""Run from dashboard/: uv run python -m unittest discover -s tests"""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "public"))

from api.analysis import align_start, last_rep_angles, similarity  # noqa: E402


def rows(*runs):
    """Build newest-first rows from oldest-first (repetitions, angles) runs."""
    out = [{"repetitions": tag, "knee_angle": a} for tag, angles in runs for a in angles]
    return out[::-1]


class LastRepAngles(unittest.TestCase):
    def test_picks_last_finished_rep(self):
        rep = list(range(0, 100, 10))
        result = rows((0, [1.0] * 9), (1, rep), (2, [5.0] * 3))
        self.assertEqual(last_rep_angles(result), (2, [float(a) for a in rep]))

    def test_ignores_older_session(self):
        # Old session reached rep 4; a new session restarted at 0.
        result = rows((4, [50.0] * 9), (0, [1.0, 2.0]))
        self.assertEqual(last_rep_angles(result), (1, [1.0, 2.0]))

    def test_short_previous_run_falls_back_to_current(self):
        result = rows((0, [1.0] * 3), (1, [7.0] * 9))
        self.assertEqual(last_rep_angles(result), (2, [7.0] * 9))


class AlignStart(unittest.TestCase):
    def test_flexion_starts_at_lowest_point(self):
        self.assertEqual(align_start([18, 10, 5, 50, 100, 50, 20], "flexion"), [5, 50, 100, 50, 20])

    def test_extension_starts_at_highest_point(self):
        self.assertEqual(align_start([72, 85, 40, 10, 40, 70], "extension"), [85, 40, 10, 40, 70])


class Similarity(unittest.TestCase):
    def test_ideal_flexion_scores_high(self):
        from api.analysis import reference_wave
        self.assertGreater(similarity([90 * v for v in reference_wave("flexion", 20)], "flexion"), 0.99)

    def test_flat_line_scores_zero(self):
        self.assertEqual(similarity([10.0] * 20, "flexion"), 0.0)


if __name__ == "__main__":
    unittest.main()
