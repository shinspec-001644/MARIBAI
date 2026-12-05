// An error we throw on purpose (bad input, wrong password, etc.)
// status = HTTP code, fields = per-field messages for inline form errors
class AppError extends Error {
  constructor(message, status = 400, fields = null) {
    super(message);
    this.status = status;
    this.fields = fields;
  }

  // Shortcut for an error tied to one input, e.g. AppError.field('amount', 'Too low')
  static field(field, message, status = 400) {
    return new AppError(message, status, { [field]: message });
  }
}

module.exports = AppError;
