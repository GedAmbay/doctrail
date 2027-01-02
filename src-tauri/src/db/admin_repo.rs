use std::collections::HashMap;

use argon2::password_hash::{PasswordHash, PasswordHasher, PasswordVerifier, SaltString};
use argon2::Argon2;
use chrono::{DateTime, NaiveDateTime, Utc};
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::db::documents_repo::MovementHistoryItem;
use crate::db::repositories::append_audit_log;
use crate::db::DbError;
use crate::models::{AuditLog, Document, Location, User};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CountBucket {
    pub label: String,
    pub count: i64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OfficeMonthBucket {
    pub office: String,
    pub year: i32,
    pub month: i32,
    pub count: i64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OfficeTurnaround {
    pub office: String,
    pub holding_now: i64,
    pub avg_days_to_return: Option<f64>,
    pub completed_trips: i64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ReportsSummary {
    pub by_year: Vec<CountBucket>,
    pub by_office: Vec<CountBucket>,
    pub by_office_month: Vec<OfficeMonthBucket>,
    pub by_location: Vec<CountBucket>,
    pub by_status: Vec<CountBucket>,
    pub documents_outside: Vec<Document>,
    pub outside_remarks: HashMap<String, String>,
    pub movements_in_range: Vec<MovementHistoryItem>,
    pub turnaround_by_office: Vec<OfficeTurnaround>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateUserInput {
    pub username: String,
    pub full_name: String,
    pub role: String, // "admin" | "employee"
    pub password: String,
    pub actor: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateLocationInput {
    pub name: String,
    pub code: Option<String>,
    pub location_type: Option<String>,
}

pub fn hash_password(plain: &str) -> Result<String, DbError> {
    let has_upper = plain.chars().any(|c| c.is_ascii_uppercase());
    let has_lower = plain.chars().any(|c| c.is_ascii_lowercase());
    let has_digit = plain.chars().any(|c| c.is_ascii_digit());
    let has_symbol = plain.chars().any(|c| !c.is_ascii_alphanumeric());

    if plain.len() < 8 || !has_upper || !has_lower || !has_digit || !has_symbol {
        return Err(DbError::Validation(
            "Password must be at least 8 characters and include uppercase, lowercase, a number, and a symbol.".to_string(),
        ));
    }
    let salt = SaltString::encode_b64(Uuid::new_v4().as_bytes())
        .map_err(|e| DbError::Validation(format!("Salt generation failed: {e}")))?;
    Argon2::default()
        .hash_password(plain.as_bytes(), &salt)
        .map(|h| h.to_string())
        .map_err(|e| DbError::Validation(format!("Password hashing failed: {e}")))
}

pub fn verify_password(plain: &str, hash: &str) -> bool {
    let Ok(parsed) = PasswordHash::new(hash) else {
        return false;
    };
    Argon2::default()
        .verify_password(plain.as_bytes(), &parsed)
        .is_ok()
}

pub fn create_user(conn: &mut Connection, input: CreateUserInput) -> Result<User, DbError> {
    let username = input.username.trim().to_string();
    let full_name = input.full_name.trim().to_string();
    let role = match input.role.trim().to_lowercase().as_str() {
        "admin" => "admin",
        "employee" => "employee",
        _ => {
            return Err(DbError::Validation(
                "Role must be 'admin' or 'employee'.".to_string(),
            ))
        }
    }
    .to_string();

    if username.is_empty() || full_name.is_empty() {
        return Err(DbError::Validation(
            "Username and full name are required.".to_string(),
        ));
    }

    let password_hash = hash_password(&input.password)?;
    let id = Uuid::new_v4().to_string();
    let now = Utc::now().to_rfc3339();
    let actor = input
        .actor
        .as_deref()
        .filter(|s| !s.trim().is_empty())
        .unwrap_or("BAC Administrator");

    let tx = conn.transaction()?;
    tx.execute(
        "INSERT INTO users (id, username, full_name, role, password_hash, is_active, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, 1, ?6, ?6)",
        params![id, username, full_name, role, password_hash, now],
    )?;

    append_audit_log(
        &tx,
        "user",
        &id,
        "create_user",
        actor,
        Some(&format!("Created {role} account '{username}' ({full_name})")),
    )?;
    tx.commit()?;

    Ok(User {
        id,
        username,
        full_name,
        role,
        is_active: true,
        created_at: now.clone(),
        updated_at: now,
    })
}

pub fn list_users(conn: &Connection) -> Result<Vec<User>, DbError> {
    let mut stmt = conn.prepare(
        "SELECT id, username, full_name, role, is_active, created_at, updated_at
         FROM users
         ORDER BY role ASC, full_name ASC",
    )?;

    let rows = stmt.query_map([], |row| {
        Ok(User {
            id: row.get(0)?,
            username: row.get(1)?,
            full_name: row.get(2)?,
            role: row.get(3)?,
            is_active: row.get::<_, i32>(4)? == 1,
            created_at: row.get(5)?,
            updated_at: row.get(6)?,
        })
    })?;

    let mut users = Vec::new();
    for u in rows {
        users.push(u?);
    }
    Ok(users)
}

pub fn toggle_user_active(
    conn: &mut Connection,
    user_id: &str,
    is_active: bool,
    actor: &str,
) -> Result<(), DbError> {
    if !is_active {
        let target: Option<(String, i32)> = conn
            .query_row(
                "SELECT role, is_active FROM users WHERE id = ?1",
                params![user_id],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .ok();

        if let Some((role, currently_active)) = target {
            if role.eq_ignore_ascii_case("admin") && currently_active == 1 {
                let active_admins: i64 = conn.query_row(
                    "SELECT COUNT(*) FROM users WHERE LOWER(role) = 'admin' AND is_active = 1",
                    [],
                    |r| r.get(0),
                )?;
                if active_admins <= 1 {
                    return Err(DbError::Validation(
                        "Cannot deactivate the last active administrator account.".to_string(),
                    ));
                }
            }
        }
    }

    let now = Utc::now().to_rfc3339();
    let tx = conn.transaction()?;
    tx.execute(
        "UPDATE users SET is_active = ?1, updated_at = ?2 WHERE id = ?3",
        params![if is_active { 1 } else { 0 }, now, user_id],
    )?;
    append_audit_log(
        &tx,
        "user",
        user_id,
        if is_active { "activate_user" } else { "deactivate_user" },
        actor,
        None,
    )?;
    tx.commit()?;
    Ok(())
}

pub fn reset_user_password(
    conn: &mut Connection,
    user_id: &str,
    new_password: &str,
    actor: &str,
) -> Result<(), DbError> {
    let hash = hash_password(new_password)?;
    let now = Utc::now().to_rfc3339();
    let tx = conn.transaction()?;
    tx.execute(
        "UPDATE users SET password_hash = ?1, updated_at = ?2 WHERE id = ?3",
        params![hash, now, user_id],
    )?;
    append_audit_log(&tx, "user", user_id, "reset_password", actor, None)?;
    tx.commit()?;
    Ok(())
}

pub fn authenticate_user(
    conn: &Connection,
    username: &str,
    password: &str,
) -> Result<User, DbError> {
    let uname = username.trim();
    let row: (String, String, String, String, String, i32, String, String) = conn
        .query_row(
            "SELECT id, username, full_name, role, password_hash, is_active, created_at, updated_at
             FROM users WHERE username = ?1",
            params![uname],
            |r| {
                Ok((
                    r.get(0)?,
                    r.get(1)?,
                    r.get(2)?,
                    r.get(3)?,
                    r.get(4)?,
                    r.get(5)?,
                    r.get(6)?,
                    r.get(7)?,
                ))
            },
        )
        .map_err(|_| DbError::Validation("Invalid username or password.".to_string()))?;

    if row.5 != 1 {
        return Err(DbError::Validation(
            "This account is inactive. Contact the BAC Administrator.".to_string(),
        ));
    }

    if !verify_password(password, &row.4) {
        return Err(DbError::Validation(
            "Invalid username or password.".to_string(),
        ));
    }

    Ok(User {
        id: row.0,
        username: row.1,
        full_name: row.2,
        role: row.3,
        is_active: true,
        created_at: row.6,
        updated_at: row.7,
    })
}

pub fn has_any_users(conn: &Connection) -> Result<bool, DbError> {
    let count: i64 = conn.query_row("SELECT COUNT(*) FROM users", [], |r| r.get(0))?;
    Ok(count > 0)
}

pub fn authenticate_and_audit(
    conn: &mut Connection,
    username: &str,
    password: &str,
) -> Result<User, DbError> {
    let user = authenticate_user(conn, username, password)?;
    let _ = append_audit_log(
        conn,
        "user",
        &user.id,
        "login",
        &user.full_name,
        Some(&format!("Signed in as '{}' ({})", user.username, user.role)),
    );
    Ok(user)
}

pub fn list_audit_logs(conn: &Connection, limit: i64) -> Result<Vec<AuditLog>, DbError> {
    let mut stmt = conn.prepare(
        "SELECT id, entity_type, entity_id, action, actor, details, created_at
         FROM audit_logs
         ORDER BY created_at DESC
         LIMIT ?1",
    )?;

    let rows = stmt.query_map(params![limit.clamp(1, 500)], |row| {
        Ok(AuditLog {
            id: row.get(0)?,
            entity_type: row.get(1)?,
            entity_id: row.get(2)?,
            action: row.get(3)?,
            actor: row.get(4)?,
            details: row.get(5)?,
            created_at: row.get(6)?,
        })
    })?;

    let mut items = Vec::new();
    for r in rows {
        items.push(r?);
    }
    Ok(items)
}

pub fn prune_audit_logs(conn: &Connection, older_than_days: i64) -> Result<i64, DbError> {
    let days = older_than_days.max(0);
    let deleted = if days == 0 {
        conn.execute("DELETE FROM audit_logs WHERE action = 'login'", [])?
    } else {
        let cutoff = (Utc::now() - chrono::Duration::days(days)).to_rfc3339();
        conn.execute(
            "DELETE FROM audit_logs WHERE created_at < ?1",
            params![cutoff],
        )?
    };
    Ok(deleted as i64)
}

pub fn create_location(
    conn: &mut Connection,
    input: CreateLocationInput,
) -> Result<Location, DbError> {
    let name = input.name.trim().to_string();
    if name.is_empty() {
        return Err(DbError::Validation("Location / office name is required.".to_string()));
    }
    let location_type = match input.location_type.as_deref() {
        Some("bac_office") => "bac_office",
        Some("requesting_office") => "requesting_office",
        Some("destination") => "destination",
        _ => "office",
    }
    .to_string();

    let id = Uuid::new_v4().to_string();
    let now = Utc::now().to_rfc3339();
    let code = input
        .code
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(String::from);

    conn.execute(
        "INSERT INTO locations (id, name, code, location_type, is_default, is_active, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, 0, 1, ?5, ?5)",
        params![id, name, code, location_type, now],
    )?;

    Ok(Location {
        id,
        name,
        code,
        location_type,
        is_default: false,
        is_active: true,
        created_at: now.clone(),
        updated_at: now,
    })
}

pub fn delete_location(conn: &Connection, location_id: &str) -> Result<(), DbError> {
    conn.execute(
        "UPDATE locations SET is_active = 0, updated_at = ?1 WHERE id = ?2 AND is_default = 0",
        params![Utc::now().to_rfc3339(), location_id],
    )?;
    Ok(())
}

pub fn get_reports_summary(
    conn: &Connection,
    date_from: Option<&str>,
    date_to: Option<&str>,
) -> Result<ReportsSummary, DbError> {
    let from_val = date_from
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("2000-01-01");
    let to_val = date_to
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("2099-12-31");

    let by_year = query_buckets_in_range(
        conn,
        "SELECT CAST(control_year AS TEXT) AS label, COUNT(*) AS cnt
         FROM documents
         WHERE substr(created_at, 1, 10) >= ?1 AND substr(created_at, 1, 10) <= ?2
         GROUP BY control_year ORDER BY control_year DESC",
        from_val,
        to_val,
    )?;
    let by_office = query_buckets_in_range(
        conn,
        "SELECT CASE WHEN TRIM(requesting_office) = '' THEN '(Unspecified)' ELSE requesting_office END AS label, COUNT(*) AS cnt
         FROM documents
         WHERE substr(created_at, 1, 10) >= ?1 AND substr(created_at, 1, 10) <= ?2
         GROUP BY label ORDER BY cnt DESC, label ASC LIMIT 20",
        from_val,
        to_val,
    )?;
    let by_location = query_buckets_in_range(
        conn,
        "SELECT CASE WHEN TRIM(current_location_name) = '' THEN '(Unspecified)' ELSE current_location_name END AS label, COUNT(*) AS cnt
         FROM documents
         WHERE substr(created_at, 1, 10) >= ?1 AND substr(created_at, 1, 10) <= ?2
         GROUP BY label ORDER BY cnt DESC, label ASC LIMIT 20",
        from_val,
        to_val,
    )?;
    let by_status = query_buckets_in_range(
        conn,
        "SELECT UPPER(status) AS label, COUNT(*) AS cnt
         FROM documents
         WHERE substr(created_at, 1, 10) >= ?1 AND substr(created_at, 1, 10) <= ?2
         GROUP BY status ORDER BY cnt DESC",
        from_val,
        to_val,
    )?;

    let mut office_month_stmt = conn.prepare(
        "SELECT CASE WHEN TRIM(requesting_office) = '' THEN '(Unspecified)' ELSE requesting_office END AS office,
                control_year, control_month, COUNT(*) AS cnt
         FROM documents
         WHERE substr(created_at, 1, 10) >= ?1 AND substr(created_at, 1, 10) <= ?2
         GROUP BY office, control_year, control_month
         ORDER BY control_year ASC, control_month ASC, cnt DESC, office ASC",
    )?;
    let by_office_month = office_month_stmt
        .query_map(params![from_val, to_val], |row| {
            Ok(OfficeMonthBucket {
                office: row.get(0)?,
                year: row.get(1)?,
                month: row.get(2)?,
                count: row.get(3)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;

    let mut remarks_stmt = conn.prepare(
        "SELECT m.document_id, m.remarks
         FROM movement_logs m
         INNER JOIN documents d ON d.id = m.document_id
         WHERE d.status = 'out'
           AND m.is_voided = 0
           AND TRIM(COALESCE(m.remarks, '')) != ''
         ORDER BY m.created_at DESC",
    )?;
    let mut outside_remarks: HashMap<String, String> = HashMap::new();
    let remarks_rows = remarks_stmt.query_map([], |row| {
        Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?))
    })?;
    for row in remarks_rows {
        let (doc_id, remark) = row?;
        outside_remarks.entry(doc_id).or_insert(remark);
    }

    let mut out_stmt = conn.prepare(
        "SELECT id, pr_number, control_year, control_month, sequence_number,
                requesting_office, particulars, amount, barcode_value,
                source_sheet_id, source_tab_name, source_row_reference, last_synced_at,
                current_location_id, current_location_name, current_holder_id, current_holder_name,
                status, registered_by, created_at, updated_at
         FROM documents
         WHERE status = 'out'
           AND substr(updated_at, 1, 10) >= ?1 AND substr(updated_at, 1, 10) <= ?2
         ORDER BY updated_at ASC",
    )?;
    let documents_outside = out_stmt
        .query_map(params![from_val, to_val], |row| {
            Ok(Document {
                id: row.get(0)?,
                pr_number: row.get(1)?,
                control_year: row.get(2)?,
                control_month: row.get(3)?,
                sequence_number: row.get(4)?,
                requesting_office: row.get(5)?,
                particulars: row.get(6)?,
                amount: row.get(7)?,
                barcode_value: row.get(8)?,
                source_sheet_id: row.get(9)?,
                source_tab_name: row.get(10)?,
                source_row_reference: row.get(11)?,
                last_synced_at: row.get(12)?,
                current_location_id: row.get(13)?,
                current_location_name: row.get(14)?,
                current_holder_id: row.get(15)?,
                current_holder_name: row.get(16)?,
                status: row.get(17)?,
                registered_by: row.get(18)?,
                created_at: row.get(19)?,
                updated_at: row.get(20)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;

    let mut mv_stmt = conn.prepare(
        "SELECT m.id, m.document_id, d.pr_number, d.requesting_office,
                m.movement_type, m.origin, m.destination,
                m.released_by, m.received_by, m.remarks, m.recorded_by,
                m.is_voided, m.corrects_movement_id, m.created_at
         FROM movement_logs m
         INNER JOIN documents d ON d.id = m.document_id
         WHERE substr(m.created_at, 1, 10) >= ?1 AND substr(m.created_at, 1, 10) <= ?2
         ORDER BY m.created_at DESC
         LIMIT 200",
    )?;
    let movements_in_range = mv_stmt
        .query_map(params![from_val, to_val], |row| {
            Ok(MovementHistoryItem {
                id: row.get(0)?,
                document_id: row.get(1)?,
                pr_number: row.get(2)?,
                requesting_office: row.get(3)?,
                movement_type: row.get(4)?,
                origin: row.get(5)?,
                destination: row.get(6)?,
                released_by: row.get(7)?,
                received_by: row.get(8)?,
                remarks: row.get(9)?,
                recorded_by: row.get(10)?,
                is_voided: row.get::<_, i32>(11)? == 1,
                corrects_movement_id: row.get(12)?,
                created_at: row.get(13)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;

    // Compute Turnaround by Office from all non-voided IN/OUT movements
    let mut trip_stmt = conn.prepare(
        "SELECT document_id, UPPER(movement_type), origin, destination, created_at
         FROM movement_logs
         WHERE is_voided = 0 AND UPPER(movement_type) IN ('IN', 'OUT')
         ORDER BY document_id ASC, created_at ASC",
    )?;
    let trip_rows = trip_stmt
        .query_map([], |row| {
            Ok((
                row.get::<_, String>(0)?,
                row.get::<_, String>(1)?,
                row.get::<_, String>(2)?,
                row.get::<_, String>(3)?,
                row.get::<_, String>(4)?,
            ))
        })?
        .collect::<Result<Vec<_>, _>>()?;

    // (holding_now, completed_trips, total_days)
    let mut turnaround_map: HashMap<String, (i64, i64, f64)> = HashMap::new();
    let mut open_trip: HashMap<String, (String, i64)> = HashMap::new();

    for (doc_id, mtype, origin, destination, created_at) in trip_rows {
        let Some(ts) = parse_timestamp_secs(&created_at) else {
            continue;
        };
        if mtype == "OUT" {
            let office = destination.trim().to_string();
            if !office.is_empty() {
                open_trip.insert(doc_id, (office, ts));
            }
        } else if mtype == "IN" {
            if let Some((out_office, out_ts)) = open_trip.remove(&doc_id) {
                let in_date = created_at.get(0..10).unwrap_or("");
                if in_date >= from_val && in_date <= to_val {
                    let office = if out_office.is_empty() {
                        origin.trim().to_string()
                    } else {
                        out_office
                    };
                    if !office.is_empty() {
                        let days = ((ts - out_ts).max(0) as f64) / 86400.0;
                        let entry = turnaround_map.entry(office).or_insert((0, 0, 0.0));
                        entry.1 += 1;
                        entry.2 += days;
                    }
                }
            }
        }
    }

    for doc in &documents_outside {
        let office = doc.current_location_name.trim();
        let label = if office.is_empty() {
            "(Unspecified)".to_string()
        } else {
            office.to_string()
        };
        let entry = turnaround_map.entry(label).or_insert((0, 0, 0.0));
        entry.0 += 1;
    }

    let mut turnaround_by_office: Vec<OfficeTurnaround> = turnaround_map
        .into_iter()
        .map(|(office, (holding_now, completed_trips, total_days))| OfficeTurnaround {
            office,
            holding_now,
            avg_days_to_return: if completed_trips > 0 {
                Some((total_days / completed_trips as f64 * 10.0).round() / 10.0)
            } else {
                None
            },
            completed_trips,
        })
        .collect();

    turnaround_by_office.sort_by(|a, b| {
        b.holding_now
            .cmp(&a.holding_now)
            .then_with(|| b.completed_trips.cmp(&a.completed_trips))
            .then_with(|| a.office.cmp(&b.office))
    });

    Ok(ReportsSummary {
        by_year,
        by_office,
        by_office_month,
        by_location,
        by_status,
        documents_outside,
        outside_remarks,
        movements_in_range,
        turnaround_by_office,
    })
}

fn parse_timestamp_secs(raw: &str) -> Option<i64> {
    if let Ok(dt) = DateTime::parse_from_rfc3339(raw) {
        return Some(dt.timestamp());
    }
    if let Ok(ndt) = NaiveDateTime::parse_from_str(raw, "%Y-%m-%d %H:%M:%S") {
        return Some(ndt.and_utc().timestamp());
    }
    None
}

fn query_buckets_in_range(
    conn: &Connection,
    sql: &str,
    from_val: &str,
    to_val: &str,
) -> Result<Vec<CountBucket>, DbError> {
    let mut stmt = conn.prepare(sql)?;
    let rows = stmt.query_map(params![from_val, to_val], |row| {
        Ok(CountBucket {
            label: row.get(0)?,
            count: row.get(1)?,
        })
    })?;
    let mut out = Vec::new();
    for r in rows {
        out.push(r?);
    }
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::Database;

    #[test]
    fn user_creation_argon2_auth_and_toggle_work() {
        let db = Database::open_in_memory().unwrap();
        db.with_conn(|conn| {
            let user = create_user(
                conn,
                CreateUserInput {
                    username: "bac_admin".to_string(),
                    full_name: "BAC Administrator".to_string(),
                    role: "admin".to_string(),
                    password: "StrongPassword123".to_string(),
                    actor: Some("System".to_string()),
                },
            )?;
            assert_eq!(user.username, "bac_admin");

            let authed = authenticate_user(conn, "bac_admin", "StrongPassword123")?;
            assert_eq!(authed.id, user.id);

            assert!(authenticate_user(conn, "bac_admin", "WrongPass").is_err());

            // Last active admin cannot be deactivated
            assert!(toggle_user_active(conn, &user.id, false, "System").is_err());

            // A second account (employee) can be deactivated and then blocked from login
            let staff = create_user(
                conn,
                CreateUserInput {
                    username: "bac_staff".to_string(),
                    full_name: "BAC Staff".to_string(),
                    role: "employee".to_string(),
                    password: "StaffPassword123".to_string(),
                    actor: Some("System".to_string()),
                },
            )?;
            toggle_user_active(conn, &staff.id, false, "System")?;
            assert!(authenticate_user(conn, "bac_staff", "StaffPassword123").is_err());

            Ok(())
        })
        .unwrap();
    }
}
