import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient
from app import main, media


class TestFlow(unittest.TestCase):
    def test_local(self):
        with (
            tempfile.TemporaryDirectory() as tmp,
            patch.object(main, "root", Path(tmp)),
        ):
            client = TestClient(main.app)
            path = Path(tmp) / "test.mp4"
            media.ff(
                "-f",
                "lavfi",
                "-i",
                "testsrc2=size=320x180:rate=25:duration=2",
                "-f",
                "lavfi",
                "-i",
                "sine=duration=2",
                "-shortest",
                path,
            )
            for assets in (False, True):
                files = {"video": ("test.mp4", path.read_bytes())}
                if assets:
                    img = Path(tmp) / "pic.jpg"
                    media.ff("-i", path, "-frames:v", 1, img)
                    files["images"] = ("pic.jpg", img.read_bytes())
                created = client.post("/projects", files=files).json()
                url = "/projects/" + created["id"]
                for stage in range(1, 6):
                    p = client.get(url).json()
                    self.assertEqual(p["stage"], stage, p["error"])
                    if stage == 5:
                        break
                    if stage == 2:
                        client.post(
                            url,
                            json=dict(
                                stage=stage, op="chat", message="第1镜字幕改为测试"
                            ),
                        )
                        p = client.get(url).json()
                        self.assertEqual(p["shots"][0]["line"], "测试")
                    response = client.post(
                        url,
                        json=dict(
                            stage=stage,
                            op="next",
                            scenes=p["shots"] if stage == 2 else [],
                        ),
                    )
                    self.assertEqual(response.status_code, 200, response.text)
                final = Path(tmp) / p["id"] / "final.mp4"
                duration, audio = media.probe(final)
                self.assertTrue(audio)
                self.assertAlmostEqual(duration, 2, delta=0.15)
                self.assertEqual(client.get(url + "/download").status_code, 200)
