use thiserror::Error;

#[derive(Debug, Error, PartialEq, Eq)]
pub enum ValidationError {
    #[error("PR number cannot be empty")]
    EmptyPrNumber,
    #[error("PR number '{0}' must follow the official YY-MM-001 format (e.g. 26-01-001)")]
    InvalidPrFormat(String),
    #[error("Control month '{0}' in PR number must be between 01 and 12")]
    InvalidControlMonth(i32),
    #[error("Sequence number '{0}' in PR number must be greater than 0")]
    InvalidSequenceNumber(i32),
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ParsedPrNumber {
    pub canonical: String,
    pub control_year: i32,
    pub control_month: i32,
    pub sequence_number: i32,
}

/// Validates and parses an official PR number in `YY-MM-NNN` format
/// (e.g., `26-01-001`, `26-02-001`, `27-01-001`).
///
/// DocTrail never generates or modifies official PR numbers; this validator
/// ensures incoming records from Google Sheets or manual registration match
/// the official format.
pub fn parse_pr_number(raw: &str) -> Result<ParsedPrNumber, ValidationError> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err(ValidationError::EmptyPrNumber);
    }

    let parts: Vec<&str> = trimmed.split('-').collect();
    if parts.len() != 3 {
        return Err(ValidationError::InvalidPrFormat(trimmed.to_string()));
    }

    let (yy_str, mm_str, seq_str) = (parts[0], parts[1], parts[2]);

    if yy_str.len() != 2 || !yy_str.chars().all(|c| c.is_ascii_digit()) {
        return Err(ValidationError::InvalidPrFormat(trimmed.to_string()));
    }
    if mm_str.len() != 2 || !mm_str.chars().all(|c| c.is_ascii_digit()) {
        return Err(ValidationError::InvalidPrFormat(trimmed.to_string()));
    }
    if seq_str.len() < 3 || !seq_str.chars().all(|c| c.is_ascii_digit()) {
        return Err(ValidationError::InvalidPrFormat(trimmed.to_string()));
    }

    let yy: i32 = yy_str
        .parse()
        .map_err(|_| ValidationError::InvalidPrFormat(trimmed.to_string()))?;
    let mm: i32 = mm_str
        .parse()
        .map_err(|_| ValidationError::InvalidPrFormat(trimmed.to_string()))?;
    let seq: i32 = seq_str
        .parse()
        .map_err(|_| ValidationError::InvalidPrFormat(trimmed.to_string()))?;

    if !(1..=12).contains(&mm) {
        return Err(ValidationError::InvalidControlMonth(mm));
    }
    if seq < 1 {
        return Err(ValidationError::InvalidSequenceNumber(seq));
    }

    Ok(ParsedPrNumber {
        canonical: trimmed.to_string(),
        control_year: 2000 + yy,
        control_month: mm,
        sequence_number: seq,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_valid_pr_numbers() {
        let parsed = parse_pr_number("26-01-001").unwrap();
        assert_eq!(parsed.canonical, "26-01-001");
        assert_eq!(parsed.control_year, 2026);
        assert_eq!(parsed.control_month, 1);
        assert_eq!(parsed.sequence_number, 1);

        let parsed2 = parse_pr_number(" 27-12-045 ").unwrap();
        assert_eq!(parsed2.canonical, "27-12-045");
        assert_eq!(parsed2.control_year, 2027);
        assert_eq!(parsed2.control_month, 12);
        assert_eq!(parsed2.sequence_number, 45);
    }

    #[test]
    fn rejects_invalid_pr_numbers() {
        assert!(parse_pr_number("").is_err());
        assert!(parse_pr_number("2026-01-001").is_err());
        assert!(parse_pr_number("26-13-001").is_err());
        assert!(parse_pr_number("26-00-001").is_err());
        assert!(parse_pr_number("26-01-000").is_err());
        assert!(parse_pr_number("26-01-12").is_err());
        assert!(parse_pr_number("PR-26-01-001").is_err());
    }
}
