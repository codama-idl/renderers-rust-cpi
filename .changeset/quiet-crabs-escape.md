---
'@codama/renderers-rust-cpi': patch
---

Escape and validate IDL values written into generated code. Docs from the IDL are rendered as escaped `doc` attributes hidden from doctests, e.g. `#[cfg_attr(not(doctest), doc = "…")]`, so that they cannot write code and code blocks within them are not run by `cargo test`. Program addresses, default public keys and default strings are rendered as escaped Rust string literals. The field names of struct values are now rendered in snake case. Attributes rendered as they are, such as fixed sizes and counts, padded offsets, number formats, and number and boolean values, must hold a value of their type, or rendering throws `CODAMA_ERROR__RENDERERS__UNSUPPORTED_NODE`. Account flags, i.e. `isSigner`, `isWritable` and `isOptional`, must be booleans too, or `either` for `isSigner`. Attributes given with another type, e.g. a size given as a string, now throw instead of being rendered as they are.
