import * as soapSchema from './PSSOAP/schemaParser.js';
import '/cdn/js/md5.js';

document.getElementById('process-notif').style.display = 'block';

function setCookie(name, value, days) {
    var expires = "";
    if (days && typeof (days) != 'string') {
        var date = new Date();
        date.setTime(date.getTime() + (days * 24 * 60 * 60 * 1000));
        expires = "; expires=" + date.toUTCString();
    } else {
        expires = days || '';
    }

    document.cookie = name + "=" + (value || "") + expires + "; path=/";
}
function getCookie(name) {
    var nameEQ = name + "=";
    var ca = document.cookie.split(';');
    for (var i = 0; i < ca.length; i++) {
        var c = ca[i];
        while (c.charAt(0) == ' ') c = c.substring(1, c.length);
        if (c.indexOf(nameEQ) == 0) return c.substring(nameEQ.length, c.length);
    }
    return null;
}
function eraseCookie(name) {
    document.cookie = name + '=; Path=/; Expires=Thu, 01 Jan 1970 00:00:01 GMT;';
}

const studentId = getCookie('studentId');
if (!studentId) {
    window.location.href = window.location.origin;
    window.location.replace(window.location.origin);
    document.body.style.display = 'none';
    throw new Error('Not logged in.');
}

const rootUrl = 'https://md-api.bqbo.workers.dev/pearson-rest/services/PublicPortalService';
const rootUrlJSON = 'https://md-api.bqbo.workers.dev/pearson-rest/services/PublicPortalService?response=application/json';
const urlRootUrlJSON = new URL(rootUrlJSON);
const userAgent = 'PowerSchool/1793340069 CFNetwork/3896.200.52 Darwin/27.2.0';
const courseTypes = {
    'BU': 'Business',
    'CS': 'Computer Science',
    'ELL': 'English Language Learners',
    'ET': 'Engineering',
    'EN': 'English',
    'SA': 'Internship',
    'VHS': 'VHS',
    'AD': 'Additional Learning',
    'FCS': 'Food Science',
    'FA': 'Fine Arts',
    'MAC': 'Math Concepts',
    'MA': 'Math',
    'PE': 'PE',
    'SC': 'Science',
    'SS': 'Social Studies',
    'SPE': 'Special Education',
    'WL': 'World Language'
}

function formatXMLNS(xmlDoc) {
    return xmlDoc.replaceAll(/ xmlns=""/g, '').replaceAll(/\n/g, '').replaceAll(/\t/g, '');
}

function generateCnonce() {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function sendCriticalErrorReload(errorData) {
    window.alert('An error occurred that was unable to be recovered from. The website will reload to attempt to fix itself.' + errorData ? '\nIf you report this error to the developer, include this error message: ' + errorData + '.' : '');
    window.location.reload();
    return;
}

function sendError(title, description, buttonText, buttonAction) {
    const fillNotif = document.querySelector('.fill-notif');
    const titleElem = document.querySelector('.fn-in h1');
    const descElem = document.querySelector('.fn-in p');
    const buttonElem = document.querySelector('.fn-in .tvButton');

    if (!fillNotif || !titleElem || !descElem || !buttonElem) {
        sendCriticalErrorReload();
        return;
    }

    try {
        document.querySelector('.fill-notif').style.display = 'block';
        document.querySelector('.fn-in h1').innerText = title;
        document.querySelector('.fn-in p').innerText = description;
        document.querySelector('.fn-in .tvButton').innerText = buttonText;
        document.querySelector('.fn-in .tvButton').addEventListener('mouseup', () => {
            buttonAction();
            document.querySelector('.fill-notif').style.display = 'none';
        });
    } catch (err) {
        sendCriticalErrorReload(err.message);
    }
}

function sendErrorBox(title, desc, fbTitle, fbDesc) {
    const errorBox = document.getElementById('errorBox');
    if (!errorBox) {
        sendError('fbTitle', 'fbDesc', 'Refresh', window.location.reload);
        return;
    }
    errorBox.innerHTML = title ? title + ': ' + desc : desc;
    errorBox.style.display = 'block';
    return;
}

function formatLocalDateTime(date = new Date()) {
    const pad = (num) => String(num).padStart(2, '0');

    const year = date.getFullYear();
    const month = pad(date.getMonth() + 1);
    const day = pad(date.getDate());

    const hours = pad(date.getHours());
    const minutes = pad(date.getMinutes());
    const seconds = pad(date.getSeconds());

    const offset = -date.getTimezoneOffset();
    const sign = offset >= 0 ? '+' : '-';
    const offsetHours = pad(Math.floor(Math.abs(offset) / 60));
    const offsetMinutes = pad(Math.abs(offset) % 60);
    const timezone = `${sign}${offsetHours}${offsetMinutes}`;

    return `${year}-${month}-${day} ${hours}:${minutes}:${seconds} ${timezone}`;
}

async function createAuthorizationHeader(url, method, cnonce) {
    if (!url || !method) throw new Error('A valid URL and method must be provided.');
    if (!(url instanceof URL)) url = new URL(url);
    cnonce = cnonce || generateCnonce();
    const headReqResp = await fetch(url, {
        'method': 'HEAD'
    });

    const digestHeader = headReqResp.headers.get('Www-Authenticate');
    if (!digestHeader || digestHeader == '') throw new Error('PowerSchool\'s Digest header wasn\'t provided.');

    const digestData = {
        'realm': digestHeader.match(/(?<=realm=")\w*/g)[0],
        'qop': digestHeader.match(/(?<=qop=")\w*/g)[0],
        'nonce': digestHeader.match(/(?<=nonce=")\w*(=?)*/g)[0]
    };

    if (!digestData.realm?.trim() || !digestData.qop?.trim() || !digestData.nonce?.trim()) throw new Error('PowerSchool didn\'t provide either the realm, nonce, or qop.');

    const h1 = md5('pearson:Protected:m0bApP5');
    const h2 = md5(method + ':' + url.pathname + url.search);
    const digest = md5(h1 + ':' + digestData.nonce + ':00000001:' + cnonce + ':' + digestData.qop + ':' + h2);
    return `Digest username="pearson", realm="${digestData.realm}", nonce="${digestData.nonce}", uri="${url.pathname + url.search}", response="${digest}", cnonce="${cnonce}", nc=00000001, qop="${digestData.qop}"`;
}

async function sendPowerSchoolRequest(xmlDoc, url, requestData, soapAction, includeCredentials, hasDigest, customFetchUrl, authHeader) {
    if (!xmlDoc || !url || !soapAction) throw new Error('An XMLDocument, URL, and SOAP Action are required to fulfill this request.');
    requestData.headers = requestData.headers || {};
    requestData.body = xmlDoc instanceof String ? xmlDoc : formatXMLNS(new XMLSerializer().serializeToString(xmlDoc));
    requestData.headers['Content-Type'] = 'text/xml; charset=UTF-8';
    requestData.headers['SOAPAction'] = soapAction;
    requestData.headers['stamp-of-time'] = formatLocalDateTime();
    requestData.headers['Accept'] = '*/*';
    requestData.headers['Accept-Language'] = 'en-US, en;q=0.9';
    requestData.headers['User-Agent'] = userAgent;
    if (hasDigest) requestData.headers['Authorization'] = authHeader || await createAuthorizationHeader(url, requestData.method || 'GET');
    requestData.credentials = requestData.credentials || includeCredentials ? 'include' : null
    return fetch(customFetchUrl || url, requestData)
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
    const sectionDepartment = courseTypes[sectionCode.slice(0, Number.isNaN(parseInt(sectionCode.slice(2, 3))) ? 2 : 3)] ?? ''
    const sectionLevel = sectionName.slice(0, 3) === 'AP ' ? 'AP' : ((sectionName.slice(-2).match(/L\d/g) || [''])[0]);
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
    const gbiPeriod = document.createElement('small');
    gbiPeriod.innerHTML = 'Period ' + sectionPeriodName + ' ';
    gbiLeftTopOverhang.appendChild(gbiPeriod);
    const gbiCode = document.createElement('small');
    gbiCode.innerHTML = sectionCode;
    gbiLeftTopOverhang.appendChild(gbiCode);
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