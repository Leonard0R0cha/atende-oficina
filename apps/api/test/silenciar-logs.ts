import { Logger } from '@nestjs/common';

// Os testes verificam comportamento; logs só poluem a saída.
Logger.overrideLogger(false);
