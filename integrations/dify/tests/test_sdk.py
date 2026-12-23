# SPDX-License-Identifier: Apache-2.0
import json
import socket
import unittest
from pathlib import Path
from unittest.mock import patch
import yaml
from dify_plugin.core.entities.plugin.setup import PluginConfiguration
from dify_plugin.entities.tool import ToolProviderConfiguration
from tools.compare_retrieval import CompareRetrievalTool
import test_policy

class SDKTests(unittest.TestCase):
    def test_manifest_and_provider(self):
        manifest=PluginConfiguration.model_validate(yaml.safe_load(Path("manifest.yaml").read_text()))
        self.assertEqual(manifest.plugins.tools,["provider/memora_checks.yaml"])
        provider=ToolProviderConfiguration.model_validate(yaml.safe_load(Path(manifest.plugins.tools[0]).read_text()))
        self.assertEqual(provider.credentials_schema,[])
        tool=provider.tools[0]
        self.assertEqual(tool.identity.name,"compare_retrieval")
        self.assertEqual([param.name for param in tool.parameters],["before_json","after_json","k"])
        self.assertEqual(tool.output_schema["properties"]["allow_release"]["type"],"boolean")
    def test_tool_actual_sdk_invoke(self):
        case=test_policy.PolicyTest()
        case.setUp()
        tool=CompareRetrievalTool.from_credentials({})
        for old,new,expected in ((case.old,case.bad,"BLOCK"),(case.old,case.good,"PASS"),(case.old,case.good[:2],"INVALID")):
            with self.subTest(expected=expected):
                with patch.object(socket.socket,"connect",side_effect=AssertionError("network forbidden")), patch.object(socket,"create_connection",side_effect=AssertionError("network forbidden")):
                    messages=list(tool.invoke({"before_json":json.dumps(old),"after_json":json.dumps(new),"k":2}))
                self.assertEqual(len(messages),3)
                result=messages[0].message.json_object
                variables={m.message.variable_name:m.message.variable_value for m in messages[1:]}
                self.assertEqual(result["verdict"],expected)
                self.assertEqual(variables,{"verdict":expected,"allow_release":expected=="PASS"})
if __name__ == "__main__":
    unittest.main()
