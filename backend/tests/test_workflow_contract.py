def test_workflow_contract_fields_and_run_delete(client, admin, staff):
    wfs = client.get("/workflows", headers=staff).json()
    wf = next(w for w in wfs if w["id"] == "lwf-doc-check")
    assert "inputSchema" in wf and "outputSchema" in wf and wf["riskLevel"] in ("low", "medium", "high")
    run = client.post("/workflows/lwf-doc-check/run", json={"shipmentId": "SHP-261204"}, headers=admin).json()["run"]
    rid = run["id"]
    assert client.delete(f"/workflow-runs/{rid}", headers=staff).status_code == 403
    assert client.delete(f"/workflow-runs/{rid}", headers=admin).status_code == 204
    runs = client.get("/workflows/lwf-doc-check/runs", headers=admin).json()
    assert all(r["id"] != rid for r in runs)
