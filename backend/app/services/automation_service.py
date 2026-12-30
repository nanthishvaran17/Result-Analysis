import time
from datetime import datetime, timezone
from typing import Optional, List, Dict, Any
from sqlalchemy.orm import Session
from app.core.database import SessionLocal
from app.models.job import AutomationJob, AutomationJobLog
from app.models.student import Student
from app.models.session import ExamSession
from app.models.subject import Subject
from app.models.result import StudentResult, SubjectResult
from app.services.pdf_service import generate_marksheet_pdf, verify_and_store_pdf, parse_and_extract_pdf
from app.services.result_service import calculate_gpa_and_status, calculate_standing_arrears, PASSING_GRADES

# In-memory pause/cancel signal flags for actively running workers
JOB_SIGNALS: Dict[str, str] = {}  # job_id -> "RUNNING", "PAUSED", "CANCELLED"

def create_automation_job(
    db: Session,
    session_id: int,
    department_code: Optional[str],
    batch: Optional[str],
    semester: Optional[int],
    student_reg_nos: Optional[List[str]],
    initiated_by: str
) -> AutomationJob:
    # Query target students
    query = db.query(Student).filter(Student.is_active == True)
    if department_code:
        query = query.filter(Student.department_code == department_code)
    if batch:
        query = query.filter(Student.batch == batch)
    if semester:
        query = query.filter(Student.current_semester == semester)
    if student_reg_nos and len(student_reg_nos) > 0:
        query = query.filter(Student.register_number.in_([r.strip().upper() for r in student_reg_nos]))

    students = query.order_by(Student.register_number.asc()).all()
    total_records = len(students)

    job = AutomationJob(
        session_id=session_id,
        department_code=department_code,
        batch=batch,
        semester=semester,
        job_type="REPRINT_SAVED",
        status="PENDING",
        total_records=total_records,
        processed_count=0,
        success_count=0,
        failed_count=0,
        initiated_by=initiated_by
    )
    db.add(job)
    db.flush()
    # Snapshot the selected registers so a partial run cannot expand to the whole class.
    db.add_all([AutomationJobLog(job_id=job.id, register_number=s.register_number,
        status="PENDING", stage="SELECT", message="Selected for processing")
        for s in students])
    db.commit()
    db.refresh(job)

    JOB_SIGNALS[job.id] = "PENDING"
    return job

def control_job(db: Session, job_id: str, action: str) -> Optional[AutomationJob]:
    job = db.query(AutomationJob).filter(AutomationJob.id == job_id).first()
    if not job:
        return None

    action = action.upper().strip()
    if action == "PAUSE":
        JOB_SIGNALS[job_id] = "PAUSED"
        job.status = "PAUSED"
    elif action == "RESUME":
        JOB_SIGNALS[job_id] = "RUNNING"
        job.status = "RUNNING"
    elif action == "CANCEL":
        JOB_SIGNALS[job_id] = "CANCELLED"
        job.status = "CANCELLED"
        job.completed_at = datetime.now(timezone.utc)
    elif action == "RETRY_FAILED":
        job.status = "RUNNING"
        JOB_SIGNALS[job_id] = "RUNNING"

    db.commit()
    db.refresh(job)
    return job

def process_single_student(
    db: Session,
    job: AutomationJob,
    student: Student,
    session: ExamSession,
    subjects: List[Subject], *, demo: bool = False
) -> bool:
    """Reprint stored grades. Only isolated test fixtures may synthesize marks."""
    try:
        subject_results_data = []
        if not demo:
            record = db.query(StudentResult).filter_by(
                student_id=student.id, session_id=session.id,
                semester=student.current_semester
            ).first()
            if not record or not record.subject_results:
                raise ValueError("Grades pending. No marksheet was generated.")
            for entry in record.subject_results:
                if not entry.subject or not entry.grade:
                    raise ValueError("Incomplete subject data.")
                subject_results_data.append(dict(code=entry.subject.code, name=entry.subject.name,
                    credits=entry.credits, grade=entry.grade, result=entry.result_status))
        else:
            target_subjects = [s for s in subjects if s.department_code == student.department_code and s.semester == student.current_semester]
            if not target_subjects:
                target_subjects = [s for s in subjects if s.department_code == student.department_code]
            if not target_subjects:
                target_subjects = subjects[:6]

            import zlib
            seed_val = zlib.crc32(student.register_number.encode()) % 100
            for i, sub in enumerate(target_subjects):
                score_factor = (seed_val + (i * 17)) % 100
                if score_factor < 10:
                    grade = "RA"
                elif score_factor > 85:
                    grade = "O"
                elif score_factor > 70:
                    grade = "A+"
                elif score_factor > 50:
                    grade = "A"
                elif score_factor > 30:
                    grade = "B+"
                else:
                    grade = "B"

                subject_results_data.append({
                    "code": sub.code,
                    "name": sub.name,
                    "credits": sub.credits,
                    "grade": grade,
                    "result": "PASS" if grade != "RA" else "RA"
                })

        # 2. Stage: PDF Generation
        pdf_path = generate_marksheet_pdf(student, session, subject_results_data)

        # 3. Stage: PDF Extraction & Verification
        pdf_rec = verify_and_store_pdf(db, student, session, pdf_path)
        if not pdf_rec.is_verified:
            raise ValueError(f"PDF extraction verification failed with status: {pdf_rec.extraction_status}")

        if not demo:
            db.add(AutomationJobLog(job_id=job.id, register_number=student.register_number,
                student_name=student.name, status="SUCCESS", stage="VERIFY",
                message="Generated PDF from existing grades.", pdf_path=pdf_path))
            db.commit()
            return True

        # 4. Stage: Academic Calculations
        calc = calculate_gpa_and_status(subject_results_data)
        
        # 5. Transactional Persistence: Upsert StudentResult
        student_res = db.query(StudentResult).filter(
            StudentResult.student_id == student.id,
            StudentResult.session_id == session.id,
            StudentResult.semester == student.current_semester
        ).first()

        standing_arrears = calculate_standing_arrears(db, student.id, session.id) + (1 if calc["result_status"] == "FAIL" else 0)

        if not student_res:
            student_res = StudentResult(
                student_id=student.id,
                session_id=session.id,
                semester=student.current_semester,
                total_credits=calc["total_credits"],
                earned_credits=calc["earned_credits"],
                gpa=calc["gpa"],
                result_status=calc["result_status"],
                arrears_count=calc["arrears_count"],
                standing_arrears_count=standing_arrears,
                is_verified=False,
                verified_at=datetime.now(timezone.utc),
                verified_by="DEMO"
            )
            db.add(student_res)
            db.flush()
        else:
            student_res.total_credits = calc["total_credits"]
            student_res.earned_credits = calc["earned_credits"]
            student_res.gpa = calc["gpa"]
            student_res.result_status = calc["result_status"]
            student_res.arrears_count = calc["arrears_count"]
            student_res.standing_arrears_count = standing_arrears
            student_res.is_verified = False
            student_res.verified_at = datetime.now(timezone.utc)
            student_res.verified_by = job.initiated_by

        # Replace subject results idempotently
        db.query(SubjectResult).filter(SubjectResult.student_result_id == student_res.id).delete()
        subject_cache = {s.code: s for s in db.query(Subject).all()}
        for item in subject_results_data:
            code = item["code"]
            sub = item.get("subject_obj") or subject_cache.get(code)
            if not sub:
                sub = Subject(
                    code=code,
                    name=item.get("name", code),
                    department_code=student.department_code,
                    semester=student.current_semester,
                    credits=item.get("credits", 3)
                )
                db.add(sub)
                db.flush()
                subject_cache[code] = sub

            sr = SubjectResult(
                student_result_id=student_res.id,
                subject_id=sub.id,
                grade=item["grade"],
                result_status="PASS" if item["grade"] in PASSING_GRADES else "RA",
                credits=sub.credits,
                is_arrear=(item["grade"] not in PASSING_GRADES),
                attempt_number=1
            )
            db.add(sr)

        # Log success
        log_entry = AutomationJobLog(
            job_id=job.id,
            register_number=student.register_number,
            student_name=student.name,
            status="SUCCESS",
            stage="VERIFY",
            message=f"Demo fixture created. Status: {calc['result_status']}, GPA: {calc['gpa']}",
            pdf_path=pdf_path
        )
        db.add(log_entry)
        db.commit()
        return True

    except Exception as e:
        db.rollback()
        log_entry = AutomationJobLog(
            job_id=job.id,
            register_number=student.register_number,
            student_name=student.name,
            status="FAILED",
            stage="PROCESS",
            message=f"Processing failed for {student.register_number}",
            error_details=str(e)
        )
        db.add(log_entry)
        db.commit()
        return False

def run_automation_worker(job_id: str, retry_failed: bool = False):
    """Run one saved selection. Resume signals wake the same worker."""
    db = SessionLocal()
    try:
        job = db.get(AutomationJob, job_id)
        if not job or job.status == "CANCELLED":
            return
        session = db.get(ExamSession, job.session_id)
        selected = {log.register_number for log in job.logs if log.stage == "SELECT"}
        latest = {log.register_number: log.status for log in job.logs
                  if log.status in {"FAILED", "SUCCESS"} and log.register_number in selected}
        if not selected:
            job.status = "FAILED"
            job.error_summary = "No saved selection. Start a new batch."
            db.commit()
            return
        targets = sorted(reg for reg in selected if
                         (latest.get(reg) == "FAILED" if retry_failed else reg not in latest))
        if job.status != "PAUSED":
            job.status = "RUNNING"
            JOB_SIGNALS[job_id] = "RUNNING"
        job.started_at = job.started_at or datetime.now(timezone.utc)
        job.completed_at = None
        db.commit()
        for reg in targets:
            db.refresh(job)
            while job.status == "PAUSED":
                time.sleep(0.5)
                db.refresh(job)
            if job.status == "CANCELLED":
                return
            student = db.query(Student).filter_by(register_number=reg, is_active=True).first()
            if not student:
                db.add(AutomationJobLog(job_id=job_id, register_number=reg, status="FAILED",
                    stage="PROCESS", message="Student no longer active"))
                success = False
            else:
                success = process_single_student(db, job, student, session, [])
            latest[reg] = "SUCCESS" if success else "FAILED"
            job.processed_count = len(latest)
            job.success_count = sum(v == "SUCCESS" for v in latest.values())
            job.failed_count = len(latest) - job.success_count
            db.commit()
        db.refresh(job)
        if job.status != "CANCELLED":
            job.status = "COMPLETED" if job.failed_count == 0 else "FAILED"
            job.completed_at = datetime.now(timezone.utc)
            db.commit()
    finally:
        db.close()
        JOB_SIGNALS.pop(job_id, None)
