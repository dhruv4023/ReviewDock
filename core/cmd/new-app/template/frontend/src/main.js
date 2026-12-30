const $ = (id) => document.getElementById(id);

$('greet').onclick = async () => {
  $('result').textContent = await window.go.main.App.Greet($('name').value);
};
// Provided by core; the dialogs are native, no further UI is needed.
$('update').onclick = () => window.go.core.Service.CheckForUpdateInteractive();
