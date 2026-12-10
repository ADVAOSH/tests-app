extends Node
## Global signal bus (autoload "Bus").

## fault = {id:StringName, severity:int (Game.Sev), title:String (Hebrew), detail:String (Hebrew), time:float, pos:Vector3}
signal fault_recorded(fault: Dictionary)
## Examiner spoken/printed instruction. kind: &"turn_left" | &"turn_right" | &"straight" | &"park" | &"info" | &"praise"
signal instruction(text: String, kind: StringName)
## Checklist shown in the HUD before a manoeuvre: items = [{text:String, done:bool}]
signal checklist_changed(title: String, items: Array)
## Player physically hit something (node may be null for kerb/building).
signal collision(node: Node)
## Drive finished. summary = Examiner.summary()
signal drive_finished(summary: Dictionary)
## HUD asks to end the drive early (pause menu "סיום").
signal quit_requested
