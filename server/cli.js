import { runCli } from '@site-kit/server';
import config from './site.config.js';

runCli(config, process.argv.slice(2));
