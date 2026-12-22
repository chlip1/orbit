import { awsIo } from "./aws.js";
import { main } from "./cli.js";

export async function run(root: string, argv: string[]): Promise<number> {
  try {
    return await main(argv, {
      root,
      makeIo: config => {
        process.env.AWS_PROFILE ??= config.profile;
        return awsIo(config.region);
      },
      log: line => console.log(line),
    });
  } catch (error) {
    console.error(`migration stopped: ${(error as Error).message}`);
    return 1;
  }
}
