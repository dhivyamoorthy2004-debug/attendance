I would like to write a python script the generate the data set for training large language models in the following format:
{"system": "", "user": "", "assis": ""}

It should take one or mode files as input and generate training data set.

The script should allow the user to edit the input files, additional prompts, and the output file name. The script should also allow the user to specify the number of training examples to generate.

Supported input file formats: .txt, .md, .json and other text-based formats.

Provide options to add more file formats like PDF, Word documents, etc. in the future.

Use LiteLLM library to connect with the local model running at http://127.0.0.1:1234/v1

LiteLLM allows to switch between different models and configurations easily.

Model name to use is "google/gemma-4-e4b".

Allow the user to specify both base URL and model name in the script.

Make all configurations items in one place either at the top or at the bottom of the script for easy access and modification.

The user should able to run the script directly as pythong script or as a command line tool with arguments for input files, output file name, number of examples, base URL, and model name.

The output file is a JSONL file where each line is a JSON object in the format {"system": "", "user": "", "assis": ""}.

Allow the user to specify the output JSON structure in the script for flexibility in case they want to change the keys or add more fields in the future.

Optionally they can provide the JSON schema as below:
```
{
  "type": "object",
  "additionalProperties": false,
  "required": [
    "question",
    "answer"
  ],
  "properties": {
    "question": {
      "type": "string"
    },
    "answer": {
      "type": "string"
    }
  }
}
```
The above endpoint supports OpenAPI schema. Pass the JSON schema to the model configuration to ensure that the generated data adheres to the specified structure.

Let the user to modify the model parameters such as temperature, max tokens, etc. in the script for better control over the generated data in the same configuration section.

Also provide options to run parallel generation of training examples to speed up the process when generating a large number of examples. Provide a switch to turn on/off parallel generation based on the user's preference and system capabilities. Also provide a way to specify the number of parallel workers to use when parallel generation is enabled.

If there is a failure in generating a training example, the script should log the error and continue with the next example instead of stopping the entire process. Provide an option to save the failed examples in a separate file for later review and analysis.

Finally, ensure that the script is well-documented with clear instructions on how to use it, including examples of command line usage and explanations of each configuration option.
