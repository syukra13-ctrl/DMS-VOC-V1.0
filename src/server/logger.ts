export class Logger {
  private static formatMessage(level: string, message: string): string {
    const timestamp = new Date().toISOString();
    return `[${timestamp}] [${level}] ${Logger.redactString(message)}`;
  }

  // Helper to sanitize sensitive keys in objects
  private static sanitize(obj: any): any {
    if (!obj) return obj;
    if (typeof obj !== 'object') return obj;
    
    const clone = { ...obj };
    const sensitiveKeys = ['password', 'password_hash', 'token', 'jwt', 'secret', 'cookie', 'database_url', 'db_url', 'api_key', 'authorization'];
    
    for (const key of Object.keys(clone)) {
      if (sensitiveKeys.some(s => key.toLowerCase().includes(s))) {
        clone[key] = '***REDACTED***';
      } else if (typeof clone[key] === 'object' && clone[key] !== null) {
        clone[key] = Logger.sanitize(clone[key]);
      }
    }
    return clone;
  }

  // Redact sensitive patterns in raw strings (TASK 14)
  public static redactString(str: string): string {
    if (!str || typeof str !== 'string') return str;
    let redacted = str;
    
    // Regex to hide postgres password in database URLs
    redacted = redacted.replace(/(postgres(?:ql)?:\/\/([^:]+):)([^@]+)(@)/gi, '$1***REDACTED***$4');
    
    // Regex for bearer tokens / authorization
    redacted = redacted.replace(/(bearer\s+)([a-zA-Z0-9\-_\s.]+)/gi, '$1***REDACTED***');
    
    // Regex for general token/password parameters in query strings
    redacted = redacted.replace(/(password|api_key|jwt|cookie|secret|session_token)=([^&\s]+)/gi, '$1=***REDACTED***');

    return redacted;
  }

  public static info(message: string, meta?: any) {
    const metaStr = meta ? ` | Meta: ${JSON.stringify(Logger.sanitize(meta))}` : '';
    console.log(Logger.formatMessage('INFO', message + metaStr));
  }

  public static warn(message: string, meta?: any) {
    const metaStr = meta ? ` | Meta: ${JSON.stringify(Logger.sanitize(meta))}` : '';
    console.warn(Logger.formatMessage('WARN', message + metaStr));
  }

  public static error(message: string, error?: any) {
    let errorMsg = '';
    if (error instanceof Error) {
      errorMsg = error.stack || error.message;
    } else {
      errorMsg = JSON.stringify(Logger.sanitize(error));
    }
    const finalMsg = error ? `${message} | Error: ${errorMsg}` : message;
    console.error(Logger.formatMessage('ERROR', finalMsg));
  }

  public static debug(message: string, meta?: any) {
    if (process.env.NODE_ENV !== 'production') {
      const metaStr = meta ? ` | Meta: ${JSON.stringify(Logger.sanitize(meta))}` : '';
      console.log(Logger.formatMessage('DEBUG', message + metaStr));
    }
  }
}

