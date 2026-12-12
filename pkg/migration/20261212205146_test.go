// Vikunja is a to-do list application to facilitate your life.
// Copyright 2018-present Vikunja and contributors. All rights reserved.
//
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.
//
// This program is distributed in the hope that it will be useful,
// but WITHOUT ANY WARRANTY; without even the implied warranty of
// MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
// GNU Affero General Public License for more details.
//
// You should have received a copy of the GNU Affero General Public License
// along with this program.  If not, see <https://www.gnu.org/licenses/>.

package migration

import (
	"testing"

	"code.vikunja.io/api/pkg/db"

	"github.com/stretchr/testify/require"
	"xorm.io/xorm/schemas"
)

type projectViewBefore20261212205146 struct {
	ID        int64  `xorm:"autoincr not null unique pk"`
	ProjectID int64  `xorm:"not null index"`
	Title     string `xorm:"varchar(255) not null"`
}

func (projectViewBefore20261212205146) TableName() string {
	return "project_views"
}

func TestAddProjectViewFilterPresets20261212205146(t *testing.T) {
	x, err := db.CreateTestEngine()
	require.NoError(t, err)
	view := projectViewBefore20261212205146{
		ProjectID: 1,
		Title:     "List",
	}
	t.Cleanup(func() {
		require.NoError(t, x.DropTables(view))
	})
	require.NoError(t, x.DropTables(view))
	require.NoError(t, x.Sync2(view))
	_, err = x.Insert(&view)
	require.NoError(t, err)

	tableMeta := func() *schemas.Table {
		tables, err := x.DBMetas()
		require.NoError(t, err)
		for _, table := range tables {
			if table.Name == view.TableName() {
				return table
			}
		}
		t.Fatal("project_views table not found")
		return nil
	}

	before := tableMeta()
	require.NotEmpty(t, before.Indexes)
	require.NoError(t, addProjectViewFilterPresets20261212205146(x))
	after := tableMeta()
	require.NotNil(t, after.GetColumn("filter_presets"))
	for _, column := range before.ColumnsSeq() {
		require.NotNilf(t, after.GetColumn(column), "migration dropped column %s", column)
	}
	for name, index := range before.Indexes {
		preserved, found := after.Indexes[name]
		require.Truef(t, found, "migration dropped index %s", name)
		require.Equal(t, index.Type, preserved.Type)
		require.Equal(t, index.Cols, preserved.Cols)
	}

	var saved projectViewBefore20261212205146
	found, err := x.ID(view.ID).Get(&saved)
	require.NoError(t, err)
	require.True(t, found)
	require.Equal(t, view, saved)
}
