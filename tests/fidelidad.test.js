// El simulador tiene que acertar Y FALLAR como un cluster real.
// [REAL]  texto capturado el 30/11/2026 en un EKS 1.36.5 de laboratorio (nodo AL2023, containerd 2.3.7, runc 1.4.3) con kubectl 1.36.1.
//         (Los errores de la CLI de AWS son de aws-cli 2.37.10, sin llamar a AWS.)
// [REAL*] capturado en ese mismo nodo con un usuario sin privilegios (nobody), no con ssm-user.
// [FUENTE] comprobado en la documentación oficial o en el código fuente, sin reproducirlo en el cluster.
// Uso: node tests/fidelidad.test.js
const fs = require("fs"), path = require("path");
global.SALIDA_PRUEBAS = []; global.EDITOR_PRUEBAS = [];
global.window = {getSelection:() => ({toString:() => ""})}; global.localStorage = {getItem:() => null, setItem(){}, removeItem(){}}; global.confirm = () => true;
const html = fs.readFileSync(path.join(__dirname, "..", "cluster-en-llamas.html"), "utf8");
const code = html.match(/<script>([\s\S]*)<\/script>/)[1].replace(/arrancarUI\(\);\s*$/, "").replace('const $ = id => document.getElementById(id);', 'const $ = id => null;');
eval(code + "\n;global.API={get S(){return S}, get P(){return P}, NIVELES, irA, ejecutarLinea, reconciliar, avanzarReloj, clusterNuevo, comprobar, errorEsquema, yamlParseTodos, get MODO(){return MODO}};");
const A = global.API; let marca = 0, fallos = 0, total = 0, o = "";
const x = c => { marca = SALIDA_PRUEBAS.length; A.ejecutarLinea(c); A.reconciliar(); return SALIDA_PRUEBAS.slice(marca).map(z => z.t).join("\n"); };
const ok = (c, m, extra) => { total++; console.log((c ? "  ✅ " : "  ❌ ") + m + (c ? "" : "\n       ⟶ " + String(extra ?? o).slice(-600).replace(/\n/g, "\n         "))); if (!c) fallos++; };
const nivel = (id, t = 10) => { while (A.MODO) x("exit"); A.irA(id); A.avanzarReloj(t); A.reconciliar(); };
const pod = (ns, f = () => true) => A.S.pods.find(p => p.ns === ns && !p.efimero && !p.borrando && f(p));
const dep = (ns, n) => A.S.objs.find(d => d.kind === "Deployment" && d.metadata.namespace === ns && (!n || d.metadata.name === n));
const pasa = s => { for (let k = 0; k < s; k += 5){ A.avanzarReloj(5); A.reconciliar(); } };
const salir = () => { for (let k = 0; k < 4 && A.MODO; k++) x("exit"); };
const aplica = y => { x("kubectl apply -f -"); marca = SALIDA_PRUEBAS.length; EDITOR_PRUEBAS.pop().alGuardar(y); A.reconciliar(); return SALIDA_PRUEBAS.slice(marca).map(z => z.t).join("\n"); };
// la primera línea de la salida (sin el eco ni las notas en español) tiene que ser EXACTAMENTE la del cluster real
const real = (cmd, esperado) => { o = x(cmd); ok(o.includes(esperado), `[REAL] ${cmd}`, `esperado: ${esperado}\nobtenido: ${o}`); };
A.clusterNuevo();

console.log("== namespaces que no existen y cosas que no están ==");
nivel(1);
real("kubectl get pods -n noexiste", "No resources found in noexiste namespace.");
o = x("kubectl get pods -n noexiste"); ok(!/NotFound/.test(o), "[REAL] listar en un namespace que no existe no da error");
real("kubectl get pod web -n noexiste", 'Error from server (NotFound): namespaces "noexiste" not found');
real("kubectl describe pod web -n noexiste", 'Error from server (NotFound): namespaces "noexiste" not found');
real("kubectl exec web -n noexiste -- ls", 'Error from server (NotFound): namespaces "noexiste" not found');
real("kubectl logs web -n noexiste", 'error: error from server (NotFound): namespaces "noexiste" not found in namespace "noexiste"');
real("kubectl delete pod web -n noexiste", 'Error from server (NotFound): pods "web" not found');
real("kubectl top pod -n noexiste", "No resources found in noexiste namespace.");
real("kubectl get events -n noexiste", "No resources found in noexiste namespace.");
real("kubectl events -n noexiste", "No events found in noexiste namespace.");
real("kubectl logs web -n nivel-1", 'error: error from server (NotFound): pods "web" not found in namespace "nivel-1"');
real("kubectl logs deploy/noexiste -n nivel-1", 'error: error from server (NotFound): deployments.apps "noexiste" not found in namespace "nivel-1"');
real("kubectl exec deploy/noexiste -n nivel-1 -- ls", 'Error from server (NotFound): deployments.apps "noexiste" not found');
real("kubectl create deployment web --image=nginx:1.27-alpine -n noexiste", 'namespaces "noexiste" not found');

console.log("== opciones y órdenes mal escritas ==");
real("kubectl get pods --namepsace nivel-1", "error: unknown flag: --namepsace\nSee 'kubectl get --help' for usage.");
real("kubectl get pods --show-label", "error: unknown flag: --show-label\nSee 'kubectl get --help' for usage.");
real("kubectl get pods -z", "error: unknown shorthand flag: 'z' in -z\nSee 'kubectl get --help' for usage.");
real("kubectl get pods -n", "error: flag needs an argument: 'n' in -n\nSee 'kubectl get --help' for usage.");
real("kubectl get pods -n kube-system -o yml", 'error: unable to match a printer suitable for the output format "yml", allowed formats are: custom-columns,custom-columns-file,go-template,go-template-file,json,jsonpath,jsonpath-as-json,jsonpath-file,kyaml,name,template,templatefile,wide,yaml');
real("kubectl get cosas", `error: the server doesn't have a resource type "cosas"`);
real("kubectl lgos web", 'error: unknown command "lgos" for "kubectl"\n\nDid you mean this?\n\tlogs');
real("kubectl gte pods", 'error: unknown command "gte" for "kubectl"\n\nDid you mean this?\n\tget');
o = x("kubectl xyz"); ok(/error: unknown command "xyz" for "kubectl"/.test(o) && !/Did you mean/.test(o), "[REAL] kubectl xyz no sugiere nada");
real("kubectl describe", 'error: You must specify the type of resource to describe. Use "kubectl api-resources" for a complete list of supported resources.');
real("kubectl taint nodes", "error: at least one taint update is required");
real("kubectl rollout foo", `error: unknown command "foo"\nSee 'kubectl rollout -h' for help and examples`);
real("kubectl create job j -n nivel-1", "error: either --image or --from must be specified");
x("kubectl create role r1 --verb=get --resource=pods -n nivel-1");
real("kubectl create role r1 --verb=get --resource=pods -n nivel-1", 'Error from server (AlreadyExists): roles.rbac.authorization.k8s.io "r1" already exists');
real("kubectl run mayus --image=Nginx:1.27 -n nivel-1", 'error: Invalid image name "Nginx:1.27": invalid reference format');
real("kubectl create deployment mayus --image=Nginx:1.27 -n nivel-1", 'error: failed to create deployment: Deployment.apps "mayus" is invalid: spec.template.spec.containers[0].name: Invalid value: "Nginx": a lowercase RFC 1123 label must consist of');
real("kubectl scale deployment saludo --replicas=1 --record -n nivel-1", "Flag --record has been deprecated, --record will be removed in the future");
o = x("kubectl rollout undo deployment/saludo --record -n nivel-1"); ok(/unknown flag: --record/.test(o), "[REAL] rollout undo no admite --record");

console.log("== permisos ==");
real("kubectl auth can-i '*' '*'", "yes");
o = x("kubectl auth can-i '*' '*'"); ok(!/Warning/.test(o), "[REAL] can-i '*' '*' no avisa de nada");
real("kubectl auth can-i get foo", "Warning: the server doesn't have a resource type 'foo'");
o = x("kubectl auth can-i get foo"); ok(/\byes\b/.test(o), "[REAL] el administrador recibe yes aunque el recurso no exista");
o = x("kubectl auth can-i impersonate users"); ok(/\byes\b/.test(o) && !/Warning/.test(o), "[REAL] can-i impersonate users: yes, sin avisos");
o = x("kubectl auth can-i list pods --as=system:serviceaccount:default:default"); ok(/\bno\b/.test(o), "[REAL] la ServiceAccount por defecto no puede listar Pods");
real("kubectl create clusterrole lab-a --verb=impersonate --resource=users", "clusterrole.rbac.authorization.k8s.io/lab-a created");
o = x("kubectl create clusterrole lab-b --verb=foo --resource=pods"); ok(/Warning: 'foo' is not a standard resource verb/.test(o) && /lab-b created/.test(o), "[REAL] un verbo raro solo avisa");
real("kubectl create clusterrole lab-c --verb=bind --resource=pods", "error: can not perform 'bind' on 'pods' in group ''");
o = x("kubectl get pods -n kube-system --as=system:serviceaccount:default:default"); ok(!/Forbidden/.test(o) || /cannot list resource "pods" in API group ""/.test(o), "[REAL] si sale Forbidden, con el texto real");

console.log("== YAML mal escrito ==");
const D = extra => `apiVersion: apps/v1\nkind: Deployment\nmetadata: {name: d, namespace: nivel-1}\nspec:\n  selector: {matchLabels: {app: d}}\n${extra.spec || ""}  template:\n    metadata: {labels: {app: d}}\n    spec:\n      containers:\n      - name: d\n        image: nginx:1.27-alpine\n${extra.cont || ""}`;
const cab = 'Error from server (BadRequest): error when creating "STDIN": Deployment in version "v1" cannot be handled as a Deployment: ';
for (const [m, y, esp] of [
  ["campo inventado", D({spec:"  replicaz: 3\n"}), cab + 'strict decoding error: unknown field "spec.replicaz"'],
  ["replicas: tres", D({spec:"  replicas: tres\n"}), cab + "json: cannot unmarshal string into Go struct field DeploymentSpec.spec.replicas of type int32"],
  ["command como texto", D({cont:"        command: sleep 3600\n"}), cab + "json: cannot unmarshal string into Go struct field Container.spec.template.spec.containers.command of type []string"],
  ["ports como mapa", D({cont:"        ports: {containerPort: 80}\n"}), cab + "json: cannot unmarshal object into Go struct field Container.spec.template.spec.containers.ports of type []v1.ContainerPort"],
  ["sin kind", D({}).replace("kind: Deployment\n", ""), 'error: error validating "STDIN": error validating data: kind not set; if you choose to ignore these errors, turn validation off with --validate=false'],
  ["sangría rota", "apiVersion: v1\nkind: ConfigMap\nmetadata:\n  name: x\n   namespace: nivel-1\n", "error: error parsing STDIN: error converting YAML to JSON: yaml: line 5: mapping values are not allowed in this context"],
  ["con tabulador", "apiVersion: v1\nkind: ConfigMap\nmetadata:\n\tname: x\n", "error: error parsing STDIN: error converting YAML to JSON: yaml: line 4: found character that cannot start any token"],
]){ o = aplica(y); ok(o.includes(esp), `[REAL] ${m}`, `esperado: ${esp}\nobtenido: ${o}`); }
o = aplica(D({cont:"        imagen: nginx\n"})); ok(/unknown field "spec\.template\.spec\.containers\[0\]\.imagen"/.test(o), "[FUENTE] el campo inventado se señala con su posición en la lista");
o = aplica('apiVersion: batch/v1\nkind: CronJob\nmetadata: {name: c, namespace: nivel-1}\nspec:\n  schedule: "30 2 * * 7"\n  jobTemplate:\n    spec:\n      template:\n        spec:\n          restartPolicy: Never\n          containers: [{name: c, image: "busybox:1.37"}]\n');
ok(o.includes('The CronJob "c" is invalid: spec.schedule: Invalid value: "30 2 * * 7": end of range (7) above maximum (6): 7'), "[REAL] el 7 no vale como domingo en un CronJob");
for (const s of ["0 3 * * *", "*/15 * * * *", "30 2 * * 1", "0 9 1 * *", "0 0 * jan-mar sun,sat", "5-10/2 1,2 * * ?", "@daily"]){ o = x(`kubectl create cronjob cr --image=busybox:1.37 --schedule="${s}" -n nivel-1 -- date`); ok(/cronjob\.batch\/cr created/.test(o), `[FUENTE] cron válido: ${s}`); x("kubectl delete cronjob cr -n nivel-1"); }
for (const s of ["60 * * * *", "* 24 * * *", "* * 0 * *", "* * * 13 *", "* * * *", "a * * * *", "*/0 * * * *"]){ o = x(`kubectl create cronjob cr --image=busybox:1.37 --schedule="${s}" -n nivel-1 -- date`); ok(/Invalid value/.test(o) && !/created/.test(o), `[FUENTE] cron inválido: ${s}`); }
o = aplica(D({})); ok(/deployment\.apps\/d created/.test(o), "un YAML correcto se aplica");

console.log("== estados de los Pods: describe, logs, exec, top ==");
for (const id of [16, 17]){ nivel(id); const p = pod("nivel-" + id); o = x(`kubectl describe pod ${p.name} -n nivel-${id}`);
  ok(/State:\s+Waiting\n\s+Reason:\s+CreateContainerConfigError/.test(o) && !/CrashLoopBackOff/.test(o), `[REAL] N${id}: sin crear el contenedor, la razón es CreateContainerConfigError`);
  o = x(`kubectl logs ${p.name} -n nivel-${id}`); ok(/is waiting to start: CreateContainerConfigError/.test(o), `[REAL] N${id}: y los logs dicen lo mismo`); }
for (const id of [21, 22]){ nivel(id); const p = pod("nivel-" + id, z => !z.node); o = x(`kubectl describe pod ${p.name} -n nivel-${id}`);
  ok(/FailedScheduling/.test(o) && /no new claims to deallocate, preemption: 0\/\d+ nodes are available/.test(o) && !/State:|Restart Count:/.test(o), `[REAL] N${id}: un Pod sin nodo no tiene State ni Restart Count`);
  o = x(`kubectl exec ${p.name} -n nivel-${id} -- ls`); ok(o.includes(`error: unable to upgrade connection: pod ${p.name} does not have a host assigned`), `[REAL] N${id}: exec en un Pod sin nodo`);
  o = x(`kubectl logs ${p.name} -n nivel-${id}`); ok(!/^error|^Error from/m.test(o), `[REAL] N${id}: logs de un Pod sin nodo no da error`); }
nivel(18, 1); let vistoOOM = false, vistoCrash = false;
for (let k = 0; k < 20; k++){ A.avanzarReloj(1); A.reconciliar(); const p = pod("nivel-18"); o = x(`kubectl describe pod ${p.name} -n nivel-18`);
  if (p.estado === "OOMKilled"){ vistoOOM = true; if (!/State:\s+Terminated\n\s+Reason:\s+OOMKilled\n\s+Exit Code:\s+137/.test(o)) { vistoOOM = null; break; } }
  if (p.estado === "CrashLoopBackOff"){ vistoCrash = true; if (!/State:\s+Waiting\n\s+Reason:\s+CrashLoopBackOff/.test(o)) { vistoCrash = null; break; } } }
ok(vistoOOM && vistoCrash, "[REAL] con OOMKilled en get, describe dice Terminated/OOMKilled/137 · [FUENTE] con CrashLoopBackOff, Waiting");
o = x("kubectl top pod -n nivel-18"); ok(/error: metrics not available yet/.test(o) && !/tragon-/.test(o.split("\n").slice(1).join("\n")), "[REAL] kubectl top no muestra un Pod al que matan por OOM");
o = x(`kubectl top pod ${pod("nivel-18").name} -n nivel-18`); ok(o.includes(`Error from server (NotFound): podmetrics.metrics.k8s.io "nivel-18/${pod("nivel-18").name}" not found`), "[REAL] ni por su nombre");
nivel(70, 20); o = x("kubectl top pod --containers -n nivel-70"); ok(/POD\s+NAME\s+CPU\(cores\)\s+MEMORY\(bytes\)/.test(o) && /\bvigia\b/.test(o), "[REAL] top --containers: una fila por contenedor");
nivel(14, 2); o = x(`kubectl logs ${pod("nivel-14").name} -n nivel-14`); ok(pod("nivel-14").estado !== "ErrImagePull" || /trying and failing to pull image/.test(o), "[FUENTE] logs con ErrImagePull");
A.avanzarReloj(6); A.reconciliar(); o = x(`kubectl logs ${pod("nivel-14").name} -n nivel-14`); ok(pod("nivel-14").estado === "ImagePullBackOff" && /is waiting to start: image can't be pulled/.test(o), "[REAL] logs con ImagePullBackOff");
real(`kubectl port-forward pod/${pod("nivel-14").name} 8080:80 -n nivel-14`, "error: unable to forward port because pod is not running. Current status=Pending");
x("kubectl set image deployment/api '*=Nginx:1.27' -n nivel-14"); { const c = dep("nivel-14", "api").spec.template.spec.containers[0]; c.image = "Nginx:1.27"; pasa(10); }
ok(A.S.pods.some(p => p.ns === "nivel-14" && p.estado === "InvalidImageName"), "[FUENTE] una imagen con mayúsculas da InvalidImageName, sin intentar descargarla", A.S.pods.filter(p => p.ns === "nivel-14").map(p => p.estado).join());
nivel(1); x("kubectl create job hecho --image=busybox:1.37 -n nivel-1 -- echo hola"); pasa(10);
real(`kubectl exec ${pod("nivel-1", p => /^hecho-/.test(p.name)).name} -n nivel-1 -- ls`, "error: cannot exec into a container in a completed pod; current phase is Succeeded");
nivel(62); real(`kubectl logs ${pod("nivel-62", p => /^app-/.test(p.name)).name} -n nivel-62`, 'Defaulted container "nginx" out of: nginx, espera-bd (init)');

console.log("== eventos ==");
nivel(1); { const p = pod("nivel-1"); o = x(`kubectl describe pod ${p.name} -n nivel-1`); const c = p.spec.containers[0];
  ok(o.includes(`spec.containers{${c.name}}: Container image "${c.image}" already present on machine and can be accessed by the pod`) && o.includes(`spec.containers{${c.name}}: Container created`) && o.includes(`spec.containers{${c.name}}: Container started`), "[REAL] describe: textos de 1.36, con el contenedor delante");
  o = x("kubectl get events -n nivel-1"); ok(/Container started/.test(o) && !/spec\.containers\{/.test(o), "[REAL] get events: los mismos textos, sin el contenedor delante"); }
x("kubectl run ultima --image=nginx -n nivel-1"); pasa(5); o = x("kubectl describe pod ultima -n nivel-1");
ok(/Pulling image "nginx"/.test(o) && /Successfully pulled image "nginx" in \d+ms \(\d+ms including waiting\)\. Image size: \d+ bytes\./.test(o), "[REAL] sin tag, la imagen se descarga siempre");

console.log("== despliegues ==");
nivel(1); x("kubectl create deployment escala --image=nginx:1.27-alpine -n nivel-1"); pasa(10); x("kubectl scale deployment escala --replicas=3 -n nivel-1"); pasa(10); x("kubectl scale deployment escala --replicas=2 -n nivel-1"); pasa(10);
for (const c of ["kubectl describe deployment escala -n nivel-1", "kubectl get events -n nivel-1"]){ o = x(c);
  ok(/Scaled up replica set escala-\S+ from 0 to 1/.test(o) && /Scaled up replica set escala-\S+ from 1 to 3/.test(o) && /Scaled down replica set escala-\S+ from 3 to 2/.test(o), `[REAL] ${c.split(" ").slice(1, 3).join(" ")}: un evento por cada cambio de réplicas`); }
nivel(70); o = x("kubectl set env deployment/web PRUEBA=1 -n nivel-70"); ok(dep("nivel-70").spec.template.spec.containers.every(c => (c.env || []).some(e => e.name === "PRUEBA")), "[REAL] set env sin -c cambia TODOS los contenedores");
real("kubectl set env deployment/web --list -n nivel-70", "# Deployment web, container vigia");
nivel(40); o = x("kubectl autoscale deployment web --min=1 --max=4 --cpu-percent=50 -n nivel-40"); ok(o.includes("Flag --cpu-percent has been deprecated, Use --cpu with percentage or resource quantity format (e.g., '70%' for utilization or '500m' for milliCPU).") && /horizontalpodautoscaler\.autoscaling\/web autoscaled/.test(o), "[REAL] --cpu-percent funciona, pero avisa");
nivel(40); o = x("kubectl autoscale deployment web --min=1 --max=4 --cpu=50% -n nivel-40"); ok(!/deprecated/.test(o) && /autoscaled/.test(o), "[REAL] --cpu=50% no avisa");
nivel(40); real("kubectl autoscale deployment web --max=4 --cpu=50% --cpu-percent=50 -n nivel-40", "error: --cpu-percent and --cpu are mutually exclusive");
nivel(14); real("kubectl rollout status deployment/api -n nivel-14 --timeout=3s", "error: timed out waiting for the condition");
pasa(620); real("kubectl rollout status deployment/api -n nivel-14", 'error: deployment "api" exceeded its progress deadline');
o = x("kubectl describe deployment api -n nivel-14"); ok(/Progressing\s+False\s+ProgressDeadlineExceeded/.test(o), "[REAL] pasado el plazo: ProgressDeadlineExceeded");
nivel(1); pasa(620); o = x("kubectl rollout status deployment/saludo -n nivel-1"); ok(/successfully rolled out|not found/.test(o), "un despliegue que ya terminó no caduca");

console.log("== drain ==");
nivel(1); x("kubectl create job hecho --image=busybox:1.37 -n nivel-1 -- echo hola"); pasa(10);
{ const p = pod("nivel-1", z => /^hecho-/.test(z.name)), vivo = pod("nivel-1", z => z.node === p.node && z.fase === "Running"); o = x(`kubectl drain ${p.node} --ignore-daemonsets --delete-emptydir-data --force`);
  ok(o.includes(`evicting pod nivel-1/${p.name}`) && o.includes(`pod/${p.name} evicted`) && !A.S.pods.includes(p), "[REAL] drain también desaloja el Pod de un Job terminado");
  ok(!vivo || o.includes(`pod/${vivo.name} evicted`), "[REAL] cada Pod desalojado sale como «evicted»"); pasa(20);
  ok(!pod("nivel-1", z => /^hecho-/.test(z.name)), "y el Job terminado no vuelve a crear Pods"); x(`kubectl uncordon ${p.node}`);
  o = x(`kubectl drain ${p.node}`); ok(/cannot delete DaemonSet-managed Pods \(use --ignore-daemonsets to ignore\): kube-system\/\S+/.test(o) && /continuing command\.\.\.\nThere are pending nodes to be drained:\n ip-\S+\ncannot delete/.test(o), "[REAL] drain sin opciones: el error y la lista de motivos"); x(`kubectl uncordon ${p.node}`); }

console.log("== DNS: nslookup de busybox 1.37 ==");
nivel(29); const ns = "kubectl run t --rm -it --image=busybox:1.37 -n nivel-29 -- nslookup ";
o = x(ns + "pagos"); ok(/Name:\s+pagos\.nivel-29\.svc\.cluster\.local/.test(o) && (o.match(/can't find pagos\.svc\.cluster\.local: NXDOMAIN/g) || []).length === 2 && /pod nivel-29\/t terminated \(Error\)/.test(o), "[REAL] nombre corto: prueba todos los dominios de search y acaba con error aunque exista");
o = x(ns + "pagos.nivel-29"); ok(/can't find pagos\.nivel-29: NXDOMAIN/.test(o) && !/Name:/.test(o), "[REAL] <svc>.<ns>: no aplica search → NXDOMAIN");
o = x(ns + "kubernetes.default"); ok(/can't find kubernetes\.default: NXDOMAIN/.test(o), "[REAL] kubernetes.default → NXDOMAIN");
o = x(ns + "pagos.nivel-29.svc.cluster.local"); ok(/Name:\s+pagos\.nivel-29/.test(o) && !/NXDOMAIN|Error/.test(o), "[REAL] nombre completo: resuelve y acaba bien");
o = x("kubectl run t --rm -it --image=busybox:1.37 -n nivel-29 -- wget -qO- -T 2 http://pagos.nivel-29"); ok(!/bad address/.test(o), "[REAL] wget sí aplica search (<svc>.<ns> funciona)");
for (const [id, corto] of [[62, "bd"], [66, "cola"]]){
  nivel(id); const ic = A.S.objs.find(d => d.kind === "Deployment" && d.metadata.namespace === "nivel-" + id && (d.spec.template.spec.initContainers || []).length).spec.template.spec.initContainers[0];
  ok(ic.command.join(" ").includes(`nslookup ${corto}.nivel-${id}.svc.cluster.local`), `[REAL] N${id}: el init espera con el nombre completo (con el corto no acabaría nunca)`, ic.command.join(" ")); }
nivel(62); x(`kubectl patch deployment app -n nivel-62 --type=json -p '[{"op":"replace","path":"/spec/template/spec/initContainers/0/command","value":["sh","-c","until nslookup bd; do sleep 2; done"]}]'`);
x("kubectl expose deployment bd --port=80 -n nivel-62"); pasa(30); o = x("kubectl get pods -n nivel-62");
ok(/Init:0\/1/.test(o), "[REAL] con «until nslookup bd» el Pod se queda en Init:0/1 aunque exista el Service");

console.log("== dentro del contenedor ==");
nivel(28); const enTienda = c => x(`kubectl exec deploy/tienda-web -n nivel-28 -- sh -c '${c}'`);
o = enTienda("wget -qO- -T 2 http://catalogo > /dev/null"); ok(/wget: bad address 'catalogo'/.test(o), "[REAL] >/dev/null no tapa los errores");
o = enTienda("wget -qO- -T 2 http://catalogo 2>/dev/null"); ok(!/bad address/.test(o), "2>/dev/null sí los tapa");
o = enTienda("wget -qO- -T 2 http://catalogo >/dev/null 2>&1"); ok(!/bad address/.test(o), ">/dev/null 2>&1 tapa las dos salidas");
o = x(`kubectl describe pod ${pod("nivel-28").name} -n nivel-28`); ok(/Readiness probe failed: wget: bad address 'catalogo'/.test(o), "[REAL] la sonda enseña el error de wget");
nivel(1); x("kubectl create deployment pesos --image=busybox:1.37 -n nivel-1 -- sleep 3600"); x("kubectl set resources deployment pesos --requests=cpu=250m,memory=64Mi --limits=memory=128Mi -n nivel-1"); pasa(20);
for (const [f, v] of [["/sys/fs/cgroup/cpu.weight", "35"], ["/sys/fs/cgroup/memory.max", "134217728"], ["/proc/1/oom_score_adj", "984"], ["/proc/self/cgroup", "0::/"], ["/proc/sys/net/ipv4/ip_unprivileged_port_start", "0"]]){
  o = x(`kubectl exec deploy/pesos -n nivel-1 -- cat ${f}`); ok(o.split("\n").map(z => z.trim()).includes(v), `[REAL] ${f} = ${v} (250m de CPU, 64Mi/128Mi de memoria)`); }
nivel(64); o = x("kubectl exec deploy/minimo -n nivel-64 -- sh"); ok(/error: Internal error occurred: Internal error occurred: error executing command in container: failed to exec in container: failed to start exec "[0-9a-f]{64}": OCI runtime exec failed: exec failed: unable to start container process: exec: "sh": executable file not found in \$PATH$/m.test(o), "[REAL] exec en una imagen sin shell");
o = x("kubectl debug -it deploy/minimo -n nivel-64 --image=busybox:1.37 --target=minimo"); ok(/Targeting container "minimo"/.test(o) && /error: "apps\/v1, Kind=Deployment" not supported by debug/.test(o) && !A.MODO, "[REAL] debug no admite Deployments"); salir();
o = x(`kubectl debug -it ${pod("nivel-64").name} -n nivel-64 --image=busybox:1.37 --target=minimo`); ok(!!A.MODO && /1 65535\s+0:00 \/pause/.test(x("ps")) && /Uid:\s+65535/.test(x("cat /proc/1/status")), "[REAL] con el nombre del Pod se ve su PID 1 (/pause, uid 65535)"); salir();

console.log("== kubectl debug node y la consola del nodo ==");
nivel(73); const nodo = pod("nivel-73").node, entra = p => x(`kubectl debug node/${nodo} -it ${p ? `--profile=${p} ` : ""}--image=busybox:1.37`);
entra("");
for (const c of ["crictl ps", "nerdctl -n k8s.io ps", "iptables-save", "systemctl status kubelet", "journalctl -u kubelet"]){ o = x(c); ok(new RegExp(`sh: ${c.split(" ")[0]}: not found`).test(o), `[REAL] sin chroot, «${c}» no existe en busybox`); }
o = x("chroot /host crictl ps"); ok(/chroot: can't execute 'crictl': No such file or directory/.test(o), "[REAL] los nodos AL2023 de EKS no traen crictl");
o = x("chroot /host"); ok(!/not permitted/.test(o) && !!A.MODO, "[REAL] con el perfil por defecto, chroot /host funciona");
o = x("crictl ps"); ok(/crictl: command not found/.test(o), "[REAL] y crictl sigue sin existir");
o = x("nerdctl -n k8s.io ps --filter name=rastro"); ok(/CONTAINER ID\s+IMAGE\s+COMMAND\s+CREATED\s+STATUS\s+PORTS\s+NAMES/.test(o) && /k8s:\/\/nivel-73\/rastro-\S+\/rastro/.test(o) && /localhost\/kubernetes\/pause:latest/.test(o), "[REAL] nerdctl ve el contenedor y su pause");
{ const id = (o.match(/\n([0-9a-f]{12})\s.*\/rastro\s*$/m) || [])[1]; const pid = (x(`nerdctl -n k8s.io inspect ${id} | grep Pid`).match(/"Pid": (\d+)/) || [])[1];
  ok(pid && x(`nerdctl -n k8s.io inspect --format '{{.State.Pid}}' ${id}`).split("\n").includes(pid), "[REAL] inspect da el PID, entero o con --format");
  ok(new RegExp(`\\b${pid}\\s+RUNNING`).test(x("ctr -n k8s.io tasks ls")), "[REAL] ctr da el mismo PID");
  o = x(`cat /proc/${pid}/cgroup`); ok(/^0::\/\.\.\/\.\.\/kubepods-besteffort-pod/m.test(o), "[REAL] sin privilegios, la ruta del cgroup sale relativa (BestEffort: ../..)");
  ok(/nsenter: setns\(\): can't reassociate to namespace 'net': Operation not permitted/.test(x(`nsenter -t ${pid} -n ip addr`)), "[REAL] nsenter necesita --profile=sysadmin");
  ok(/iptables-save v1\.8\.8 \(nf_tables\): Could not fetch rule set generation id: Permission denied \(you must be root\)/.test(x("iptables-save")), "[REAL] iptables-save también");
  ok(/active \(running\)/.test(x("systemctl status kubelet")), "[REAL] systemctl status sí funciona");
  x("exit"); ok(!!A.MODO, "el primer exit sale del chroot"); x("exit"); ok(!A.MODO, "el segundo exit sale de la sesión");
  entra("sysadmin"); ok(/inet 10\./.test(x(`nsenter -t ${pid} -n ip addr`)), "[REAL] con sysadmin, nsenter funciona hasta sin chroot");
  o = x(`cat /proc/${pid}/cgroup`); ok(/^0::\/kubepods\.slice\/kubepods-besteffort\.slice\//m.test(o), "[REAL] con sysadmin, la ruta del cgroup sale completa");
  x("chroot /host"); ok(/KUBE-S/.test(x("iptables-save")), "[REAL] con sysadmin y chroot, iptables-save funciona"); salir(); }
nivel(74); { const p = pod("nivel-74"); x(`kubectl debug node/${p.node} -it --image=busybox:1.37`); x("chroot /host"); const id = (x("nerdctl -n k8s.io ps --filter name=medido").match(/\n([0-9a-f]{12})\s.*\/medido\s*$/m) || [])[1];
  const pid = x(`nerdctl -n k8s.io inspect --format '{{.State.Pid}}' ${id}`).match(/^\d+$/m)[0]; o = x(`cat /proc/${pid}/cgroup`); ok(/^0::\/\.\.\/\.\.\/\.\.\/kubepods-burstable\.slice\/kubepods-burstable-pod/m.test(o), "[REAL] Burstable visto sin privilegios: ../../.."); salir(); }
nivel(73); o = x(`kubectl debug node/${nodo} -it --profile=inventado --image=busybox:1.37`); ok(/error: unknown profile: inventado/.test(o) && !A.MODO, "[REAL] un perfil inventado da error");

console.log("== nodo con el kubelet parado ==");
nivel(76); const roto = A.S.nodes.find(n => n.name === A.S.datos.cka.roto);
o = x(`kubectl debug node/${roto.name} -it --profile=sysadmin --image=busybox:1.37`); ok(!A.MODO && /Pending/.test(o), "[REAL] kubectl debug node no puede entrar: su Pod se queda en Pending"); salir();
x(`aws ssm start-session --target ${roto.id}`); ok(/ssm-user/.test(x("whoami")), "por SSM entras como ssm-user");
o = x("systemctl status kubelet"); ok(/inactive \(dead\)/.test(o), "[REAL*] systemctl status no pide root");
o = x("systemctl start kubelet"); ok(/Failed to start kubelet\.service: Access denied\nSee system logs and 'systemctl status kubelet\.service' for details\./.test(o) && roto.roto, "[REAL*] systemctl start sin sudo: Access denied");
o = x("journalctl -u kubelet"); ok(/No journal files were opened due to insufficient permissions\./.test(o), "[REAL*] journalctl sin sudo no abre nada");
o = x("nerdctl -n k8s.io ps"); ok(/rootless containerd not running\?/.test(o), "[REAL*] nerdctl sin sudo");
x("sudo systemctl start kubelet"); ok(!roto.roto, "[REAL] con sudo sí arranca"); salir();
nivel(54, 2); { const r = A.S.nodes.find(n => n.roto); pasa(40); const t = A.S.pods.filter(p => p.node === r.name && p.estado === "Terminating");
  o = x("kubectl get pods -A"); ok(t.length > 0 && t.every(p => new RegExp(`${p.name}\\s+\\d+/\\d+\\s+Terminating`).test(o)), "[REAL] los Pods de un nodo caído se quedan en Terminating, junto a sus sustitutos", o.slice(0, 900) + "\nTerminating: " + t.map(p => p.name).join());
  x(`aws ssm start-session --target ${r.id}`); x("sudo systemctl start kubelet"); salir(); pasa(5); ok(!A.S.pods.some(p => p.estado === "Terminating"), "[REAL] al volver el kubelet, desaparecen"); }

console.log("== aws ==");
nivel(1);
real("aws eks describe-cluster", "aws: [ERROR]: An error occurred (ParamValidation): the following arguments are required: --name");
o = x("aws eks describe-cluster-versions --query 'clusterVersions[0].[status,versionStatus]' --output text"); ok(/standard-support\s+STANDARD_SUPPORT/.test(o), "[FUENTE] status (obsoleto) en minúsculas y versionStatus en mayúsculas");
o = x(`aws ssm send-command --instance-ids ${A.S.nodes[0].id} --parameters 'commands=["uptime"]'`); ok(/required: --document-name/.test(o), "[FUENTE] send-command exige --document-name");

console.log("== lo que enseñan los textos, las chuletas y la guía ==");
{ const dir = path.join(__dirname, "..", "chuletas");
  const ficheros = fs.readdirSync(dir).filter(f => f.endsWith(".md")).map(f => [f, fs.readFileSync(path.join(dir, f), "utf8")]);
  const guia = path.join(__dirname, "..", "docs", "NIVELES.md");
  const todo = [...A.NIVELES.filter(Boolean).map(n => [n.m, ...(n.p || []), n.a, n.sol].join("\n")), ...ficheros.map(f => f[1]), fs.existsSync(guia) ? fs.readFileSync(guia, "utf8") : ""].join("\n");
  for (const [re, que] of [
    [/kubectl debug (-it )?deploy/, "kubectl debug con un Deployment"],
    [/(sudo|Ya dentro[^"]*:) crictl|\\ncrictl|^crictl /m, "usar crictl en un nodo AL2023 de EKS"],
    [/chroot`? falla|sin --profile=sysadmin no te deja/, "que chroot /host falla sin sysadmin"],
    [/--cpu-percent=\d+ -n/, "--cpu-percent como forma recomendada"],
    [/until nslookup [a-z]+;/, "esperar con nslookup y el nombre corto"],
    [/-- nslookup (kubernetes\.default|<svc>\.<otro-ns>|<servicio>)(\s|$)/m, "nslookup con un nombre que da error"],
    [/0 o 7 = domingo/, "el 7 como domingo en un CronJob"],
    [/sin (`?-c`?):? ?(,? ?va al primero|el primero)/, "set env sin -c va al primero"],
    [/se desbloquean en orden/, "niveles bloqueados"],
    [/NO están cifrados/, "Secrets sin cifrar en EKS"],
    [/cero cortes/, "cero cortes solo con readiness"],
    [/top nunca pasa del límite/, "que top muestra un Pod en bucle de OOM"],
  ]) ok(!re.test(todo), `nadie enseña: ${que}`, (todo.match(re) || [])[0]);
  // todos los objetos completos de las chuletas cumplen el esquema oficial de Kubernetes 1.36
  let objetos = 0; const malos = [];
  for (const [f, t] of ficheros) for (const m of t.matchAll(/```yaml\n([\s\S]*?)```/g)){
    if (!/^apiVersion:/m.test(m[1]) || !/^kind:/m.test(m[1]) || /^\s*…\s*$/m.test(m[1])) continue;      // sin los esquemas con «…»
    let docs; try { docs = A.yamlParseTodos(m[1]); } catch(e){ malos.push(`${f}: ${e.message}`); continue; }
    for (const d of docs){ if (!d || !d.kind) continue; objetos++; const e = A.errorEsquema(d); if (e) malos.push(`${f} (${d.kind}): ${e}`); }
  }
  ok(objetos >= 10 && !malos.length, `los ${objetos} objetos YAML de las chuletas cumplen el esquema oficial de Kubernetes 1.36`, malos.join("\n"));
}
console.log(fallos ? `\n${fallos} FALLOS de ${total}` : `\n${total} comprobaciones\nTODO OK`); process.exitCode = fallos ? 1 : 0;
