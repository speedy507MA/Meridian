import * as soapSchema from './PSSOAP/schemaParser.js';
import './md5.js';
import { setCookie, getCookie, eraseCookie, md5, rootUrl, rootUrlJSON, urlRootUrlJSON, userAgent, courseTypes, formatXMLNS, generateCnonce, sendCriticalErrorReload, sendError, sendErrorBox, formatLocalDateTime, createAuthorizationHeader, sendPowerSchoolRequest } from './shared.js';

if (getCookie('studentId')) {
    document.querySelector('#process-notif h1').innerHTML = 'Attempting to Log You In'
    document.getElementById('process-notif').style.display = 'block';
    window.location.href = '/home.html';
    window.location.replace(window.location.origin + '/home.html');
    throw new Error('Halted execution to allow new window to load.');
}

const errorBox = document.getElementById('errorBox');
const loginForm = document.querySelector('#totpValidate');

loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();

    document.getElementById('process-notif').style.display = 'block';
    errorBox.style.display = 'none';

    let loginXMLResponse;
    try {
        loginXMLResponse = await sendPowerSchoolRequest(((doc) => {
            doc.getElementsByTagNameNS(soapSchema.NAMESPACES.SOAP, 'Header')[0].appendChild(doc.importNode((new DOMParser().parseFromString(`<wsse:Security soap:mustUnderstand="0" xmlns:soap="${soapSchema.NAMESPACES.SOAP}" xmlns:wsse="http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-wssecurity-secext-1.0.xsd"><wsse:UsernameToken><wsse:Username>pearson</wsse:Username><wsse:Password Type="http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-username-token-profile-1.0#PasswordDigest">AAAAAAAAAAAAAAAAAAAAAAAAAAA=</wsse:Password></wsse:UsernameToken></wsse:Security>`, 'application/xml')).documentElement, true));
            doc.getElementsByTagNameNS(soapSchema.NAMESPACES.SOAP, 'Body')[0].appendChild(soapSchema.createLoginToPublicPortal(doc, {
                'username': { 'cdata': e.target.querySelector('#ci-username').value },
                'password': { 'cdata': e.target.querySelector('#ci-password').value }
            }));
            return doc;
        })(soapSchema.structXML(true)), rootUrl, { 'method': 'POST' }, 'urn:loginToPublicPortal', true, false);

        document.getElementById('process-notif').style.display = 'none';

        const loginXMLData = new DOMParser().parseFromString(await loginXMLResponse.text(), 'application/xml');
        const loginErrorMessage = loginXMLData.querySelector('messageVOs');
        if (loginErrorMessage) {
            sendErrorBox(loginErrorMessage.querySelector('title').textContent, loginErrorMessage.querySelector('description').textContent + '.', 'Critical Error', 'There was an issue logging into PowerSchool and the error failed to display.')
        }

        setCookie('studentId', parseInt(loginXMLData.querySelector('studentIDs').textContent), 'Session');

        window.location.href = '/home.html';

        return;
    } catch (err) {
        sendErrorBox(null, loginXMLResponse ? 'The login request failed. Code: ' + loginXMLResponse.status + ' (' + loginXMLResponse.statusText + ').' : 'The login request failed.', 'Critical Error', 'There was an issue logging into PowerSchool and the error failed to display.');
        return;
    }
});