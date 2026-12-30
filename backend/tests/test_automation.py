from app.core.database import SessionLocal
from app.services.automation_service import create_automation_job, control_job
from app.models.job import AutomationJob

def test_automation_job_lifecycle():
    db = SessionLocal()
    try:
        job = create_automation_job(
            db=db,
            session_id=1,
            department_code="CSE",
            batch="2022-2026",
            semester=5,
            student_reg_nos=None,
            initiated_by="test_admin"
        )
        assert job.id is not None
        assert job.status == "PENDING"
        assert job.total_records >= 12

        # Control signals
        job_paused = control_job(db, job.id, "PAUSE")
        assert job_paused.status == "PAUSED"

        job_resumed = control_job(db, job.id, "RESUME")
        assert job_resumed.status == "RUNNING"

        job_cancelled = control_job(db, job.id, "CANCEL")
        assert job_cancelled.status == "CANCELLED"
    finally:
        db.close()


def test_unavailable_result_never_becomes_a_grade():
    from app.models.result import StudentResult
    from app.models.student import Student
    from app.models.session import ExamSession
    from app.services.automation_service import process_single_student
    db = SessionLocal()
    try:
        student = db.query(Student).filter(~Student.results.any()).first()
        assert student is not None
        session = db.get(ExamSession, 1)
        job = create_automation_job(db, session.id, None, None, None,
                                    [student.register_number], "test")
        assert not process_single_student(db, job, student, session, [])
        assert not db.query(StudentResult).filter_by(student_id=student.id).first()
    finally:
        db.close()

def test_retry_keeps_selected_registers_and_counts():
    from app.models.student import Student
    from app.services.automation_service import run_automation_worker
    with SessionLocal() as db:
        selected = db.query(Student).filter(~Student.results.any()).first()
        reg = selected.register_number
        job = create_automation_job(db, 1, None, None, None, [reg], "test")
        run_automation_worker(job.id)
        db.refresh(job)
        assert job.status == "FAILED"
        control_job(db, job.id, "RETRY_FAILED")
        run_automation_worker(job.id, True)
        db.refresh(job)
        assert job.failed_count == job.processed_count == job.total_records == 1
        assert {log.register_number for log in job.logs} == {reg}
