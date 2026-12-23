# SPDX-License-Identifier: Apache-2.0
from typing import Any
from dify_plugin import ToolProvider
class MemoraChecksProvider(ToolProvider):
    def _validate_credentials(self, credentials: dict[str, Any]) -> None:
        pass
