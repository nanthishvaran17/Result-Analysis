import os
import sys
from pathlib import Path

backend_dir = Path(__file__).resolve().parent.parent
if str(backend_dir) not in sys.path:
    sys.path.insert(0, str(backend_dir))

from datetime import datetime, timezone
from app.core.database import SessionLocal, engine, Base
from app.models.user import User
from app.models.student import Department, Student
from app.models.session import ExamSession
from app.models.subject import Subject
from app.models.result import StudentResult, SubjectResult
from app.models.pdf_record import ResultPdf
from app.models.job import AutomationJob, AutomationJobLog
from app.models.audit import AuditLog
from app.core.security import get_password_hash

from app.services.automation_service import process_single_student, create_automation_job

def run_seed():
    print("Ensuring database tables...")
    Base.metadata.create_all(bind=engine)

    db = SessionLocal()
    try:
        # Bootstrap accounts only on an empty database. Existing passwords never change here.
        if db.query(User).count() == 0:
            for username, role, label in [
                ("admin", "ADMIN", "Controller of Examinations"),
                ("exam_officer", "EXAM_STAFF", "Examination Officer"),
                ("faculty_viewer", "VIEWER", "Faculty Viewer"),
            ]:
                password = os.getenv(f"NEC_{username.upper()}_PASSWORD")
                if not password:
                    continue
                if not 12 <= len(password.encode()) <= 72:
                    raise ValueError("Use a staff password of 12 to 72 bytes.")
                db.add(User(username=username, email=f"{username}@example.invalid",
                            hashed_password=get_password_hash(password), full_name=label,
                            role=role, is_active=True))
            db.commit()

        # 2. Departments
        dept_data = [
            ("CSE-CS", "Computer Science and Engineering (Cyber Security)"),
            ("CSE", "Computer Science and Engineering"),
            ("IT", "Information Technology"),
            ("ECE", "Electronics and Communication Engineering"),
            ("AIDS", "Artificial Intelligence and Data Science"),
            ("MECH", "Mechanical Engineering")
        ]
        for code, name in dept_data:
            if not db.query(Department).filter(Department.code == code).first():
                db.add(Department(code=code, name=name))
        db.commit()

        # 3. Examination Sessions
        sessions = [
            ExamSession(
                session_code="NOV_DEC_2025",
                session_name="Nov/Dec 2025 End Semester Autonomous Examinations",
                academic_year="2025-2026",
                semester_type="ODD",
                is_active=True,
                is_locked=False
            ),
            ExamSession(
                session_code="APR_MAY_2025",
                session_name="Apr/May 2025 End Semester Autonomous Examinations",
                academic_year="2024-2025",
                semester_type="EVEN",
                is_active=False,
                is_locked=True
            )
        ]
        for sess in sessions:
            if not db.query(ExamSession).filter(ExamSession.session_code == sess.session_code).first():
                db.add(sess)
        db.commit()

        active_sess = db.query(ExamSession).filter(ExamSession.session_code == "NOV_DEC_2025").first()

        # 4. Subjects
        subjects = [
            Subject(code="CS3591", name="Computer Networks", department_code="CSE", semester=5, credits=4),
            Subject(code="CS3501", name="Compiler Design", department_code="CSE", semester=5, credits=4),
            Subject(code="CB3491", name="Cryptography and Cyber Security", department_code="CSE", semester=5, credits=3),
            Subject(code="CS3551", name="Distributed Computing", department_code="CSE", semester=5, credits=3),
            Subject(code="CCS375", name="Cloud Computing", department_code="CSE", semester=5, credits=3),
            Subject(code="CS3511", name="Networks and Security Laboratory", department_code="CSE", semester=5, credits=2),
            Subject(code="EC3501", name="Digital Signal Processing", department_code="ECE", semester=5, credits=4),
            Subject(code="EC3551", name="Transmission Lines and Waveguides", department_code="ECE", semester=5, credits=3),
            Subject(code="EC3511", name="Signal Processing Laboratory", department_code="ECE", semester=5, credits=2)
        ]
        for sub in subjects:
            if not db.query(Subject).filter(Subject.code == sub.code).first():
                db.add(sub)
        db.commit()

        # Only build synthetic fixtures in a fresh, explicitly selected test database.
        if os.getenv("NEC_DEMO_FIXTURES") != "1" or db.query(Student).first():
            return
        cse_names = [(f"Demo Student {i:02}", f"710022104{i:03}") for i in range(1,21)]
        for name, reg in cse_names:
            if not db.query(Student).filter(Student.register_number == reg).first():
                s = Student(
                    register_number=reg,
                    name=name,
                    department_code="CSE",
                    batch="2022-2026",
                    current_semester=5,
                    section="A",
                    email=f"{reg.lower()}@college.edu",
                    is_active=True
                )
                db.add(s)
        db.commit()

        # 6. Pre-process results for first 12 CSE students
        subjects_list = db.query(Subject).all()
        target_students = db.query(Student).filter(Student.department_code == "CSE").limit(12).all()

        if db.query(StudentResult).filter(StudentResult.session_id == active_sess.id).count() < 12 and target_students:
            print("Executing initial verification & marksheet generation for sample CSE cohort...")
            init_job = create_automation_job(
                db=db,
                session_id=active_sess.id,
                department_code="CSE",
                batch="2022-2026",
                semester=5,
                student_reg_nos=[s.register_number for s in target_students],
                initiated_by="admin"
            )
            init_job.status = "COMPLETED"
            init_job.started_at = datetime.now(timezone.utc)
            init_job.completed_at = datetime.now(timezone.utc)
            db.commit()

            for student in target_students:
                success = process_single_student(db, init_job, student, active_sess, subjects_list, demo=True)
                init_job.processed_count += 1
                if success:
                    init_job.success_count += 1
                else:
                    init_job.failed_count += 1
            db.commit()

        print("Local examination cohort ready.")
    finally:
        db.close()

if __name__ == "__main__":
    run_seed()

