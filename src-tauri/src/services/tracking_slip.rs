//! Dedicated Tracking Slip Generation & Windows Printing Service.
//!
//! Responsibilities (implemented in Step 4):
//! - Automatic tracking slip data generation from existing document records
//! - Local Code 128 barcode generation from official PR numbers (YY-MM-001)
//! - A4 printable slip rendering & layout customization
//! - Windows printer discovery, selection, direct printing, and reprinting
//! - Print history logging (`print_logs`), strictly separated from `movement_logs`
//! - Guaranteed offline operation without internet access
