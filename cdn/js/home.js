import * as soapSchema from './PSSOAP/schemaParser.js';
import '/cdn/js/md5.js';
import { setCookie, getCookie, eraseCookie, md5, rootUrl, rootUrlJSON, urlRootUrlJSON, userAgent, courseTypes, formatXMLNS, generateCnonce, sendCriticalErrorReload, sendError, sendErrorBox, formatLocalDateTime, createAuthorizationHeader, sendPowerSchoolRequest } from './shared.js';

document.getElementById('process-notif').style.display = 'block';

const studentId = getCookie('studentId');
if (!studentId) {
    window.location.href = window.location.origin;
    window.location.replace(window.location.origin);
    document.body.style.display = 'none';
    throw new Error('Not logged in.');
}

let dataReqResp;
try {
    dataReqResp = await sendPowerSchoolRequest(((doc) => {
        doc.getElementsByTagNameNS(soapSchema.NAMESPACES.SOAP, 'Body')[0].appendChild(soapSchema.createGetStudentData(doc, {
            'userSessionVO': soapSchema.createUserSessionVO(doc, {
                'serviceTicket': '',
                'userId': studentId,
                'userType': 2
            }),
            'studentIDs': studentId,
            'qil': soapSchema.createQueryIncludeListVO(doc, {
                'includes': [1]
            })
        }));
        return doc;
    })(soapSchema.structXML(false)), rootUrlJSON, { 'headers': { 'Accept-Encoding': 'gzip, deflate, br' }, 'method': 'POST' }, 'urn:getStudentData', true, true, rootUrl);
} catch (e) {
    sendError('Request Error', 'There was a problem requesting your grades from PowerSchool.\nError Details (if any): ' + e.message, 'Refresh', window.location.reload);
    throw e;
}

document.getElementById('process-notif').style.display = 'none';

const dataReqXML = new DOMParser().parseFromString(await dataReqResp.text(), 'application/xml');

if (dataReqXML?.querySelector('messageVOs msgCode')?.textContent == 1) {
    eraseCookie('studentId');
    window.location.href = window.location.origin;
    window.location.replace(window.location.origin);
    document.body.style.display = 'none';
    throw new Error('Not logged in.');
}

let photoReqResp;
let usePhoto;
try {
    photoReqResp = await sendPowerSchoolRequest(((doc) => {
        doc.getElementsByTagNameNS(soapSchema.NAMESPACES.SOAP, 'Body')[0].appendChild(soapSchema.createGetStudentPhoto(doc, {
            'userSessionVO': soapSchema.createUserSessionVO(doc, {
                'serviceTicket': '',
                'userId': studentId,
                'userType': 2
            }),
            'studentID': studentId
        }));
        return doc;
    })(soapSchema.structXML(false)), rootUrlJSON, { 'method': 'POST' }, 'urn:getStudentPhoto', true, true, rootUrl);
    usePhoto = true;
} catch (e) {
    usePhoto = false;
    sendError('Request Error', 'Meridian was unable to fetch your student photo, so your profile picture will appear blank.', 'Ok', () => { });
    throw e;
}
try {
    if (usePhoto) {
        let photoReqXML = new DOMParser().parseFromString(await photoReqResp.text(), 'application/xml');
        const photoData = photoReqXML.querySelector('return').textContent;
        if (!photoData) throw 0
        const photo = document.querySelector('.npc-image');
        photo.src = 'data:image/jpeg;base64,' + photoReqXML.querySelector('return').textContent;
        photo.style.display = 'block';
        document.querySelector('.npc-placeholder').style.display = 'none';
    } else throw 0
} catch (e) { }

for (let item of document.querySelectorAll('.nlc-item')) {
    item.addEventListener('mouseup', () => {
        window.location.href = item.getAttribute('href');
    });
}

const studentDataVOs = dataReqXML.querySelector('studentDataVOs');
const studentFirstName = studentDataVOs.querySelector('student firstName').textContent;
const studentLastName = studentDataVOs.querySelector('student lastName').textContent;
const studentGradeLevel = studentDataVOs.querySelector('student gradeLevel').textContent;
document.querySelector('#welcome-message').innerHTML = studentFirstName + ' ' + studentLastName + ', Grade ' + studentGradeLevel;

const terms = [...dataReqXML.querySelectorAll('studentDataVOs > terms')];
const sections = [...dataReqXML.querySelectorAll('studentDataVOs > sections')];
const periods = [...dataReqXML.querySelectorAll('studentDataVOs > periods')];
const finalGrades = [...dataReqXML.querySelectorAll('studentDataVOs > finalGrades')];
const reportingTerms = [...dataReqXML.querySelectorAll('studentDataVOs > reportingTerms')];
const attendanceCodes = [...dataReqXML.querySelectorAll('studentDataVOs > attendanceCodes')];
const attendance = [...dataReqXML.querySelectorAll('studentDataVOs > attendance')];
const teachers = [...dataReqXML.querySelectorAll('studentDataVOs > teachers')];

sections.sort((a, b) => {
    const periodA = periods.find(p => p.querySelector('sortOrder').textContent == a.querySelector('periodSort').textContent);
    const periodB = periods.find(p => p.querySelector('sortOrder').textContent == b.querySelector('periodSort').textContent);

    const periodNumberA = parseInt(periodA.querySelector('name').textContent);
    const periodNumberB = parseInt(periodB.querySelector('name').textContent);

    return periodNumberA - periodNumberB
});

document.querySelector('#welcome-date').innerHTML = terms.find(t => t.querySelector('parentTermId').textContent == '0').querySelector('title').textContent;

document.documentElement.style.setProperty('--course-count', dataReqXML.querySelectorAll('sections').length);

for (const section of sections) {
    const sectionName = section.querySelector('schoolCourseTitle').textContent;
    const sectionId = section.querySelector(':scope > id').textContent;
    const sectionCode = section.querySelector('courseCode').textContent;
    const sectionDepartment = courseTypes[sectionCode.match(/^[A-Z]+/i)?.[0] ?? ''] ?? ''
    const sectionLevel = sectionName.slice(0, 3) === 'AP ' ? 'AP' : ((sectionName.slice(-2).match(/L\d/g) || ['Unleveled'])[0]);
    const sectionRoom = section.querySelector('roomName').textContent;
    const sectionPeriod = periods.find(p => p.querySelector('sortOrder').textContent == section.querySelector('periodSort').textContent);
    const sectionPeriodName = parseInt(sectionPeriod.querySelector('name').textContent);
    const sectionPeriodId = parseInt(sectionPeriod.querySelector('id').textContent);
    const sectionTerm = terms.find(t => t.querySelector('id').textContent == section.querySelector('termID').textContent);
    const sectionMaxReportingTerms = reportingTerms.filter(t => {
        const rEnd = new Date(t.querySelector('endDate').textContent);
        const rStart = new Date(t.querySelector('startDate').textContent);
        const tEnd = new Date(sectionTerm.querySelector('endDate').textContent);
        const tStart = new Date(sectionTerm.querySelector('startDate').textContent);
        return Math.abs((rEnd - rStart) - (tEnd - tStart)) <= (5 * 24 * 60 * 60 * 1000);
    });

    const sectionFinalGrade = finalGrades.find(g => {
        const grId = g.querySelector('reportingTermId').textContent;
        const gsId = g.querySelector('sectionid').textContent;
        for (const sectionMaxReportingTerm of sectionMaxReportingTerms) {
            const reportingId = sectionMaxReportingTerm.querySelector('id').textContent;
            if ((reportingId == grId) && (sectionId == gsId)) return true;
        }
        return false;
    });
    const sectionFinalGradeLetter = sectionFinalGrade?.querySelector('grade')?.textContent || '__';
    const sectionFinalGradePercentage = Math.round(parseFloat(sectionFinalGrade?.querySelector('percent')?.textContent)) || '';
    const sectionAbsentCount = attendance.filter(a => {
        const code = a.querySelector('attCodeid').textContent;
        let aCode = attendanceCodes.filter(c => {
            const aCode = c.querySelector('attCode').textContent;
            return aCode == 'AE' || aCode == 'A' || aCode == 'AU' || aCode == 'TA';
        });
        aCode = aCode.map(c => c.querySelector('id')?.textContent);
        let found = false;
        for (const fCode of aCode) {
            found = (fCode == code);
            if (found) break;
        }
        return found && a.querySelector('periodid').textContent == sectionPeriodId;
    }).length;
    const sectionTardyCount = attendance.filter(a => {
        const code = a.querySelector('attCodeid').textContent;
        let aCode = attendanceCodes.filter(c => {
            const aCode = c.querySelector('attCode').textContent;
            return aCode == 'TX' || aCode == 'TU';
        });
        aCode = aCode.map(c => c.querySelector('id')?.textContent);
        let found = false;
        for (const fCode of aCode) {
            found = (fCode == code);
            if (found) break;
        }
        return found && a.querySelector('periodid').textContent == sectionPeriodId;
    }).length;
    const sectionTeacher = teachers.find(t => t.querySelector('id').textContent == section.querySelector('teacherID').textContent);
    const sectionTeacherId = parseInt(sectionTeacher.querySelector('id').textContent);
    const sectionTeacherFirstName = sectionTeacher.querySelector('firstName').textContent;
    const sectionTeacherLastName = sectionTeacher.querySelector('lastName').textContent;

    const gbItem = document.createElement('div');
    gbItem.className = 'gb-item';
    const gbiLeft = document.createElement('div');
    gbiLeft.className = 'gbi-left';
    const gbiLeftTop = document.createElement('div');
    gbiLeftTop.className = 'gbi-left-top';
    const gbiLeftTopOverhang = document.createElement('div');
    gbiLeftTopOverhang.className = 'gbi-left-top-overhang';
    const gbiPSCont = document.createElement('p');
    const gbiPeriod = document.createElement('small');
    gbiPeriod.innerHTML = 'Period ' + sectionPeriodName + ' ';
    gbiPSCont.appendChild(gbiPeriod);
    const gbiCode = document.createElement('small');
    gbiCode.innerHTML = sectionCode;
    gbiPSCont.appendChild(gbiCode);
    gbiLeftTopOverhang.appendChild(gbiPSCont);
    const gbiDept = document.createElement('div');
    gbiDept.className = 'gbilt-section-banner';
    const gbiDeptP = document.createElement('p');
    gbiDeptP.innerHTML = sectionDepartment;
    gbiDept.appendChild(gbiDeptP);
    gbiLeftTopOverhang.appendChild(gbiDept);
    const gbiLevel = document.createElement('div');
    gbiLevel.className = 'gbilt-section-banner';
    const gbiLevelP = document.createElement('p');
    gbiLevelP.innerHTML = sectionLevel;
    gbiLevel.appendChild(gbiLevelP);
    gbiLeftTopOverhang.appendChild(gbiLevel);
    gbiLeftTop.appendChild(gbiLeftTopOverhang);
    const gbiName = document.createElement('h4');
    gbiName.innerHTML = sectionName;
    gbiLeftTop.appendChild(gbiName);
    const gbiExtra = document.createElement('small');
    const gbiTeacher = document.createElement('a');
    gbiTeacher.innerHTML = sectionTeacherFirstName + ' ' + sectionTeacherLastName + ', ';
    gbiExtra.appendChild(gbiTeacher);
    const gbiRoom = document.createElement('span');
    gbiRoom.innerHTML = 'Room ' + sectionRoom;
    gbiExtra.appendChild(gbiRoom);
    gbiLeftTop.appendChild(gbiExtra);
    gbiLeft.appendChild(gbiLeftTop);
    const gbiLeftBottom = document.createElement('div');
    gbiLeftBottom.className = 'gbi-left-bottom';
    const gbiAttendance = document.createElement('p');
    const gbiAbsences = document.createElement('span');
    gbiAbsences.className = 'gbi-absences';
    gbiAbsences.innerHTML = sectionAbsentCount;
    gbiAttendance.appendChild(gbiAbsences);
    gbiAttendance.innerHTML += ' absences, ';
    const gbiTardies = document.createElement('span');
    gbiTardies.className = 'gbi-tardies';
    gbiTardies.innerHTML = sectionTardyCount;
    gbiAttendance.appendChild(gbiTardies);
    gbiAttendance.innerHTML += ' tardies';
    gbiLeftBottom.appendChild(gbiAttendance);
    gbiLeft.appendChild(gbiLeftBottom);
    gbItem.appendChild(gbiLeft);
    const gbiRightContainer = document.createElement('div');
    gbiRightContainer.className = 'gbi-right'
    const gbiRight = document.createElement('div');
    const gbiLetterGrade = document.createElement('h1');
    gbiLetterGrade.innerHTML = sectionFinalGradeLetter;
    gbiRight.appendChild(gbiLetterGrade);
    const gbiPercentGrade = document.createElement('small');
    gbiPercentGrade.innerHTML = sectionFinalGradePercentage + '%';
    gbiRight.appendChild(gbiPercentGrade);
    gbiRightContainer.appendChild(gbiRight);
    gbItem.appendChild(gbiRightContainer);
    document.querySelector('.gradebook-container').appendChild(gbItem);
}

document.querySelector('#logout-btn').addEventListener('mouseup', () => {
    sendPowerSchoolRequest(((doc) => {
        doc.getElementsByTagNameNS(soapSchema.NAMESPACES.SOAP, 'Body')[0].appendChild(soapSchema.createLogout(doc, {
            'userSessionVO': soapSchema.createUserSessionVO(doc, {
                'serviceTicket': '',
                'userId': studentId,
                'userType': 2
            })
        }));
        return doc;
    })(soapSchema.structXML(false)), rootUrl, { 'method': 'POST' }, 'urn:logout', true, false);
    eraseCookie('studentId');
    window.location.href = window.location.origin;
    window.location.replace(window.location.origin);
    throw new Error('Not logged in.');
});