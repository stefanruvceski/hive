// Every consumer of the event outbox (ADR 0003), by name. The outbox keeps an event until each of
// them has registered and read it. Money only registers once the user accepts the receipt import. Names only: src/lib never imports modules.

export const EVENT_CONSUMERS: readonly string[] = ['money'];
