# SPDX-License-Identifier: Apache-2.0
from collections.abc import Generator
from typing import Any
from dify_plugin import Tool
from dify_plugin.entities.tool import ToolInvokeMessage
from memora_dify.policy import evaluate
class CompareRetrievalTool(Tool):
    def _invoke(self, tool_parameters: dict[str, Any]) -> Generator[ToolInvokeMessage, None, None]:
        result = evaluate(tool_parameters.get("before_json"), tool_parameters.get("after_json"), tool_parameters.get("k"))
        yield self.create_json_message(result)
        yield self.create_variable_message("verdict", result["verdict"])
        yield self.create_variable_message("allow_release", result["allow_release"])
