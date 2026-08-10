import unittest
from pathlib import Path
from unittest.mock import call, patch

from app.core.environment import load_application_environment


class EnvironmentLoadingTests(unittest.TestCase):
    def test_backend_environment_loads_before_repository_fallback(self):
        backend_dir = Path("/workspace/backend")

        with patch("app.core.environment.load_dotenv") as load_dotenv:
            load_application_environment(backend_dir)

        self.assertEqual(
            load_dotenv.call_args_list,
            [
                call(backend_dir / ".env", override=False),
                call(backend_dir.parent / ".env", override=False),
            ],
        )


if __name__ == "__main__":
    unittest.main()
